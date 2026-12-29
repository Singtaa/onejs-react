import { Fragment, createElement, memo, type ReactNode, type Ref, useCallback, useState } from 'react';
import { createPortal } from './renderer';
import type { VisualElement } from './types';

declare const CS: any;

/**
 * Row plumbing behind the `renderItem` prop on ListView and TreeView.
 *
 * UI Toolkit owns the row elements and recycles them: `makeItem` creates a
 * pooled element, `bindItem` points it at a data index, `unbindItem` releases
 * it, `destroyItem` retires it. `renderItem` layers React on top without taking
 * that ownership away. `makeItem` hands back a plain container, `bindItem`
 * records which index that container is showing, and every bound container
 * becomes the target of one React portal. React owns what is inside a row; the
 * collection view keeps doing the virtualization.
 *
 * A portal is keyed by its container's C# handle, so a recycled container keeps
 * its portal across binds and React never tears the target down. What goes
 * inside is keyed separately, by the row's index: see RowPortal.
 */

type RenderRow = (index: number, data: unknown) => ReactNode;

/** One pooled row element that the collection view currently has bound. Never mutated: a bind makes a new one. */
interface BoundRow {
    element: VisualElement;
    index: number;
    /** Row data resolved at bind time. TreeView supplies it; ListView reads itemsSource instead. */
    data: unknown;
}

interface RowPortals {
    makeItem: () => VisualElement;
    bindItem: (element: VisualElement, index: number, data?: unknown) => void;
    unbindItem: (element: VisualElement, index: number, data?: unknown) => void;
    destroyItem: (element: VisualElement) => void;
    /** Portals for the currently bound rows. Render inside the collection element. */
    portals: ReactNode;
}

function handleOf(element: VisualElement): number {
    return (element as unknown as { __csHandle: number }).__csHandle;
}

/**
 * Turn a `renderItem` callback into the four imperative collection callbacks
 * plus the portals that fill the bound rows.
 *
 * Pass `undefined` to opt out: the callbacks are still returned (hooks run
 * unconditionally) but no portal is produced, so the caller can forward the
 * user's own imperative callbacks instead.
 */
function useRowPortals(renderRow: RenderRow | undefined, stateless: boolean): RowPortals {
    const [rows, setRows] = useState<BoundRow[]>([]);

    // All four callbacks are stable for the life of the component. They are
    // assigned to C# delegate properties, and every reassignment burns a slot in
    // the native callback table (4096 of them), so re-rendering must not churn
    // them. They only close over setRows, which React keeps stable.
    const makeItem = useCallback((): VisualElement => {
        const el = new CS.UnityEngine.UIElements.VisualElement();
        // The pooled row is a container, not the content. Fill the row box so a
        // renderItem root that lays itself out (flexGrow, alignment, padding)
        // sees the height the collection view reserved for it.
        el.style.flexGrow = 1;
        return el as VisualElement;
    }, []);

    const bindItem = useCallback((element: VisualElement, index: number, data?: unknown) => {
        setRows(prev => {
            const handle = handleOf(element);
            const at = prev.findIndex(r => handleOf(r.element) === handle);
            if (at < 0) return [...prev, { element, index, data }];
            // Also when the index is the one it had: a bind says the item changed.
            const next = prev.slice();
            next[at] = { element, index, data };
            return next;
        });
    }, []);

    const releaseRow = useCallback((element: VisualElement) => {
        setRows(prev => {
            const handle = handleOf(element);
            const at = prev.findIndex(r => handleOf(r.element) === handle);
            if (at < 0) return prev;
            const next = prev.slice();
            next.splice(at, 1);
            return next;
        });
    }, []);

    const unbindItem = useCallback((element: VisualElement) => releaseRow(element), [releaseRow]);
    // A destroyed row element must drop its portal too, or React would keep
    // rendering into a C# object that no longer exists. Unity calls destroyItem
    // without a preceding unbindItem when it shrinks the pool.
    const destroyItem = useCallback((element: VisualElement) => releaseRow(element), [releaseRow]);

    const portals = renderRow
        ? rows.map(row => createElement(RowPortal, { key: String(handleOf(row.element)), row, renderRow, stateless }))
        : null;

    return { makeItem, bindItem, unbindItem, destroyItem, portals };
}

/**
 * One row's portal: React's contents, UI Toolkit's container.
 *
 * Memoised, so a bind renders the one row it touched. `row` is a new object on
 * every bind and `renderRow` a new function on every render of the list's
 * owner, and those are the two reasons a row has to render. Nothing here
 * compares items: an app may change one in place and render again.
 *
 * Two keys are at work, and they answer different questions. This component's
 * key is the container's handle rather than the row's index, because the handle
 * is unique by construction: two pooled elements briefly holding the same index
 * during a refresh would be a duplicate key, and a container never collides
 * with itself. The contents are keyed by the row's index, so
 * they do NOT survive being pointed at a different row: a component with state
 * (an expanded row, an editing flag) is rebuilt rather than carrying state over
 * from the item that scrolled away. `stateless` is the app's word that there is
 * no such state (ListView's `statelessRows`): one key for every item, so React
 * patches the contents across.
 */
const RowPortal = memo(({ row, renderRow, stateless }: { row: BoundRow; renderRow: RenderRow; stateless: boolean }) => {
    const key = stateless ? 'row' : String(row.index);
    return createPortal(createElement(Fragment, { key }, renderRow(row.index, row.data)), row.element);
});
RowPortal.displayName = 'RowPortal';

interface RowCollectionProps {
    type: 'ojs-listview' | 'ojs-treeview';
    hostRef: Ref<VisualElement>;
    hostProps: object;
    /** Undefined for a collection whose rows the app builds itself. */
    renderRow: RenderRow | undefined;
    stateless?: boolean;
}

/**
 * The collection element, with its bound rows inside.
 *
 * A component of its own, below ListView and TreeView, so that the bound rows
 * are not their state. A bind renders this component alone, with the props it
 * already had: `renderRow` is then the same function, and only the row that
 * changed renders. When the owner renders, `renderRow` is new and every row does.
 */
export function RowCollection({ type, hostRef, hostProps, renderRow, stateless = false }: RowCollectionProps) {
    const { portals, ...callbacks } = useRowPortals(renderRow, stateless);
    if (!renderRow) return createElement(type, { ...hostProps, ref: hostRef });
    return createElement(type, { ...hostProps, ...callbacks, ref: hostRef }, portals);
}
