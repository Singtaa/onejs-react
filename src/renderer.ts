import Reconciler from 'react-reconciler';
import { version as reactVersion, type ReactNode, type ReactPortal } from 'react';
import { hostConfig, setSyncRunner, type Container } from 'onejs-elements/host-config';
import type { RenderContainer } from './types';
import type { OurHostConfig } from './our-host-config';
import { releaseImageCache } from './image-cache';
import { captureState, offerLeft, untakeLeft, readSnapshot, takeSavedRoot, readWebSnapshot, canRestore, withRestoredHooks, checkRestore, without, noteCheck, noteFallback, takeReport, type SavedRoot } from './keep-state';

declare const console: { log: (...args: unknown[]) => void; error: (...args: unknown[]) => void };

// Create the reconciler, through the element operations typed as React 19's host config (our-host-config.ts).
const reconciler = Reconciler(hostConfig as unknown as OurHostConfig);

// Inject into dev tools with full configuration
// This enables React DevTools to inspect the component tree
reconciler.injectIntoDevTools({
    bundleType: 1, // 0 for prod, 1 for dev
    version: reactVersion,
    rendererPackageName: 'onejs-react',
});

// Track roots for hot reload / re-render
const roots = new Map<RenderContainer, ReturnType<typeof reconciler.createContainer>>();

// react-reconciler 0.31 (React 19) inserted onUncaughtError/onCaughtError ahead of
// onRecoverableError in createContainer's signature. @types/react-reconciler (0.28.x)
// predates them, so the call is typed manually here; with the 0.28-shaped arg list the
// root's onCaughtError slot is left null at runtime and any error boundary catch
// throws "onCaughtError is not a function".
type RootErrorHandler = (error: unknown, errorInfo: unknown) => void;
const createContainer = reconciler.createContainer as unknown as (
  containerInfo: Container,
  tag: number,
  hydrationCallbacks: null,
  isStrictMode: boolean,
  concurrentUpdatesByDefaultOverride: null,
  identifierPrefix: string,
  onUncaughtError: RootErrorHandler,
  onCaughtError: RootErrorHandler,
  onRecoverableError: RootErrorHandler,
  transitionCallbacks: null
) => ReturnType<typeof reconciler.createContainer>;

// The one log line for an error a boundary caught, whichever boundary caught
// it. The message, the JS stack and the component stack go out in a single
// console.error, so the Unity Console shows one entry per error rather than
// one per part.
function logCaughtError(error: unknown, errorInfo: unknown): void {
  const err = error instanceof Error ? error : new Error(String(error));
  const componentStack = (errorInfo as { componentStack?: string } | null)?.componentStack;
  const parts = [`[OneJS React] Error caught by an error boundary: ${err.message}`];
  if (err.stack) parts.push(err.stack);
  if (componentStack) parts.push(`Component stack:${componentStack}`);
  console.error(parts.join('\n'));
}

// Register the renderer's teardown as a runtime teardown hook. The OneJS runtime
// (QuickJSUIBridge.Dispose) invokes __runTeardown() right before destroying the JS
// context on hot reload / stop.
//
// It unmounts every root first, which fires useEffect/useLayoutEffect cleanups
// while the context is still alive; otherwise they never run and stale C#
// subscriptions (e.g. from useEventSync) leak across reloads. Then, with no
// element left showing them, it destroys the textures the <Image> cache made,
// which nothing else would ever release.
//
// __runTeardown drains its list, so the hook re-arms itself: a render after an
// explicit __runTeardown registers it again.
let teardownHookRegistered = false;
function teardown(): void {
  teardownHookRegistered = false;
  unmountAll();
  releaseImageCache();
}

function ensureTeardownHook(): void {
  if (teardownHookRegistered) return;
  const g = globalThis as any;
  if (typeof g !== 'undefined' && typeof g.__onTeardown === 'function') {
    g.__onTeardown(teardown);
    teardownHookRegistered = true;
  }
}

// While a root's first render after a hot reload starts from kept state, its errors are
// collected here instead of logged: one means the kept state does not fit the new code, and
// the root renders again from scratch, which logs as usual if it fails too.
let keptStateErrors: unknown[] | null = null;

let webRestore: { roots: SavedRoot[]; next: number; failed: boolean } | null = null;

/** Keep the snapshot in the persistent renderer, outside the evaluated cart. */
export function capturePreviewState(): string {
  return captureState(roots.values());
}

/**
 * Try the snapshot once. The host disposes the attempted cart on false, and mounts it again
 * with `hooks: false`: every component fresh, and what `useKept` left still handed over.
 */
export function restorePreviewState(snapshot: string, mount: () => void, { hooks = true }: { hooks?: boolean } = {}): boolean {
  offerLeft(readSnapshot(snapshot));
  const saved = hooks ? readWebSnapshot(snapshot) : [];
  if (saved.length === 0 || saved.every(root => Object.keys(root).length === 0)) {
    mount();
    return true;
  }
  const restore = { roots: saved, next: 0, failed: false };
  webRestore = restore;
  try {
    mount();
    return !restore.failed && restore.next === saved.length;
  } finally {
    webRestore = null;
  }
}

function createRoot(container: RenderContainer): ReturnType<typeof reconciler.createContainer> {
  const root = createContainer(
    container as Container,
    0, // the root tag; react-reconciler 0.31 makes every root concurrent whatever this says
    null, // hydrationCallbacks
    false, // isStrictMode
    null, // concurrentUpdatesByDefaultOverride
    '', // identifierPrefix
    (error) => (keptStateErrors ? keptStateErrors.push(error) : console.error('[OneJS React] Uncaught error:', error)),
    (error, info) => (keptStateErrors ? keptStateErrors.push(error) : logCaughtError(error, info)),
    (error) => (keptStateErrors ? keptStateErrors.push(error) : console.error('[OneJS React] Recoverable error:', error)),
    null // transitionCallbacks
  );
  roots.set(container, root);
  return root;
}

/**
 * A root's first render after a hot reload, starting hooks from the state the old context
 * kept (keep-state.ts). Rendered synchronously, so the result can be checked before anything
 * else runs: a throw means rendering from scratch; a restored component whose hooks turn out
 * to have changed means rendering again without it, then from scratch if that does not
 * settle. Returns false when the caller should render from scratch.
 */
function renderKeepingState(element: ReactNode, container: RenderContainer, saved: SavedRoot, strict = false): boolean {
  const r = reconciler as any;
  if (!canRestore() || typeof r.updateContainerSync !== 'function' || typeof r.flushSyncWork !== 'function') return false;
  let keep = saved;
  for (let attempt = 0; attempt < 2; attempt++) {
    const root = createRoot(container);
    const errors: unknown[] = (keptStateErrors = []);
    let restored = new Set<string>();
    try {
      restored = withRestoredHooks(keep, () => {
        r.updateContainerSync(element, root, null, null);
        r.flushSyncWork();
      });
    } catch (e) {
      errors.push(e);
    } finally {
      keptStateErrors = null;
    }
    if (errors.length > 0) {
      unmount(container);
      untakeLeft();
      if (strict) return false;
      const e = errors[0];
      noteFallback(`the first render with the kept state threw (${e instanceof Error ? e.message : String(e)})`);
      return false;
    }
    const check = checkRestore(root, saved, restored);
    if (strict) return check.fresh.length === 0 && check.gone === 0;
    const changed = check.fresh.filter(f => f.why === 'its hooks changed' && f.path in keep).map(f => f.path);
    if (changed.length === 0) {
      noteCheck(check);
      return true;
    }
    unmount(container);
    untakeLeft();
    keep = without(keep, changed);
  }
  noteFallback('the kept state did not fit the new code');
  return false;
}

export function render(element: ReactNode, container: RenderContainer): void {
  ensureTeardownHook();

  let root = roots.get(container);

  if (!root) {
    if (webRestore !== null) {
      if (webRestore.failed) return;
      const saved = webRestore.roots[webRestore.next++];
      if (saved === undefined || Object.keys(saved).length > 0) {
        webRestore.failed = saved === undefined || !renderKeepingState(element, container, saved, true);
        return;
      }
    } else {
      const saved = takeSavedRoot();
      if (saved && renderKeepingState(element, container, saved)) return;
    }
    root = createRoot(container);
  }

  reconciler.updateContainer(element, root, null, () => {});

  // Try to flush synchronous work
  try {
    if (typeof (reconciler as any).flushSyncWork === 'function') {
      (reconciler as any).flushSyncWork();
    } else if (typeof (reconciler as any).flushSync === 'function') {
      (reconciler as any).flushSync(() => {});
    }
  } catch (e) {
    // Sync flush failed, rely on microtasks
  }
}

export function unmount(container: RenderContainer): void {
  const root = roots.get(container);
  if (!root) return;
  roots.delete(container);

  const r = reconciler as any;
  // Tear the tree down synchronously. updateContainer(null, ...) only *schedules*
  // the unmount, which never gets a scheduler tick during a hot-reload teardown
  // (the context is destroyed immediately after). updateContainerSync + flushSyncWork
  // runs the commit now, firing useLayoutEffect cleanups during it.
  if (typeof r.updateContainerSync === 'function') {
    r.updateContainerSync(null, root, null, null);
    if (typeof r.flushSyncWork === 'function') r.flushSyncWork();
  } else {
    reconciler.updateContainer(null, root, null, () => {});
  }
  // useEffect (passive) cleanups are queued by the unmount commit, not run by it.
  // Flush them now so they also fire before the context goes away.
  if (typeof r.flushPassiveEffects === 'function') r.flushPassiveEffects();
}

// Hot reload hooks for JSRunner (QuickJSUIBridge has no other way to reach the renderer):
// the state of every root, handed to C# before the context goes, and the line saying what
// the new context kept.
{
  const g = globalThis as any;
  g.__onejsCaptureState = (): number => {
    const json = captureState(roots.values());
    if (g.__bridge) g.__bridge.ReloadSnapshot = json;
    return json.length;
  };
  g.__onejsTakeReloadReport = (): string => takeReport();
}

/**
 * Unmount every active root. Invoked by the OneJS runtime teardown hook before the
 * JS context is destroyed (hot reload / stop) so component cleanups run.
 */
export function unmountAll(): void {
  // Snapshot keys first: unmount() mutates the roots map.
  for (const container of Array.from(roots.keys())) {
    unmount(container);
  }
}

/**
 * Render `children` into a different container, outside the normal parent
 * hierarchy. The returned node must be included in a render tree (i.e. returned
 * from a component) to take effect.
 *
 * Unlike the DOM, UI Toolkit has no `z-index`: paint order follows the element
 * hierarchy (later siblings draw on top) and a parent with `overflow: hidden`
 * clips its descendants. Portaling a subtree into a top-level container such as
 * `__root` lets modals, tooltips, and other overlays escape clipping and paint
 * above the rest of the UI.
 *
 * @param children  React nodes to render into `container`.
 * @param container Target VisualElement, e.g. `__root` or a ref'd element.
 * @param key       Optional React key for the portal.
 *
 * @example
 * function Modal({ children }: { children: ReactNode }) {
 *     return createPortal(
 *         <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
 *             {children}
 *         </View>,
 *         __root
 *     )
 * }
 */
export function createPortal(children: ReactNode, container: RenderContainer, key: string | null = null): ReactPortal {
  // `react-reconciler`'s ReactPortal type ({ containerInfo, implementation, ... })
  // is structurally different from `react`'s ReactPortal (extends ReactElement with
  // type/props). The runtime value is a valid portal either way; bridge the known
  // @types discrepancy so consumers get `react`'s ReactPortal, matching react-dom.
  return reconciler.createPortal(children, container as Container, null, key) as unknown as ReactPortal;
}

/**
 * Execute a callback synchronously, flushing all updates before returning.
 * Useful for tests or when you need immediate UI updates.
 */
export function flushSync<T>(callback: () => T): T {
    // react-reconciler 0.31 names it flushSyncFromReconciler; flushSync is the
    // name older versions used.
    const r = reconciler as any;
    const sync = r.flushSyncFromReconciler ?? r.flushSync;
    if (typeof sync === 'function') return sync(callback);
    return callback();
}

// Controlled inputs commit their onChange synchronously (see host-config)
setSyncRunner(flushSync);

/**
 * Batch multiple updates together for better performance.
 * All updates inside the callback are batched into a single render.
 */
export function batchedUpdates<T>(callback: () => T): T {
    if (typeof (reconciler as any).batchedUpdates === 'function') {
        return (reconciler as any).batchedUpdates(callback);
    }
    // Fallback: just call the callback
    return callback();
}

// Export for testing/debugging
export function getRoot(container: RenderContainer) {
    return roots.get(container);
}

/**
 * Get debug info about all active render roots.
 * Useful for debugging and DevTools integration.
 */
export function getDebugInfo() {
    return {
        activeRoots: roots.size,
        reconcilerVersion: '0.31.0',
        reactVersion,
    };
}
