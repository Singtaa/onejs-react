import { useState, useEffect, useLayoutEffect, useMemo, useRef, useReducer } from "react"
import { leftTaken, leftUnder, onLeave } from "./keep-state"

// QuickJS environment declarations
declare function requestAnimationFrame(callback: (time: number) => void): number;
declare function cancelAnimationFrame(id: number): void;

/**
 * Syncs a value from C# (or any external source) to React state, checking every frame.
 *
 * Has two modes depending on whether a `select` function is provided:
 *
 * **Simple mode** (no selector): Compares values with `Object.is`. Best for primitives
 * (numbers, strings, booleans) and cases where the getter returns a new object each time.
 *
 * **Selector mode**: Extracts an array of comparable values to watch. Re-renders only when
 * any selected value changes. Essential for C# proxy objects where the proxy reference is
 * cached: without a selector, you'd be comparing the same proxy to itself.
 * The returned value is always read fresh from the getter during render.
 *
 * @param getter: Function that returns the current value (called every frame)
 * @param selectOrDeps: Either a selector function or a dependency array
 * @param deps: Optional dependency array (only when using a selector)
 * @returns The current value, updated each frame if changed
 *
 * @example
 * // Simple: sync a C# property (primitives)
 * const health = useFrameSync(() => player.Health)
 * const score = useFrameSync(() => gameManager.Score)
 *
 * @example
 * // Selector: watch specific properties on a C# proxy object
 * const place = useFrameSync(
 *     () => gameState.currentPlace,
 *     (p) => [p?.Name, p?.NPCs?.Count, p?.Items?.Count]
 * )
 *
 * @example
 * // Selector: with a version stamp from C#
 * const quest = useFrameSync(
 *     () => questManager.activeQuest ?? null,
 *     (q) => [q?.Version]
 * )
 *
 * @example
 * // Simple with dependencies (if the source reference can change)
 * const health = useFrameSync(() => currentPlayer.Health, [currentPlayer])
 */
export function useFrameSync<T>(
    getter: () => T,
    selectOrDeps?: ((value: T) => readonly unknown[]) | readonly unknown[],
    deps?: readonly unknown[]
): T {
    // Determine which mode we're in
    const hasSelector = typeof selectOrDeps === "function"
    const select = hasSelector ? selectOrDeps as (value: T) => readonly unknown[] : undefined
    const effectDeps = hasSelector ? (deps ?? []) : (selectOrDeps as readonly unknown[] ?? [])

    // Safe despite the conditional: a given call site always passes the same
    // overload shape, so the branch (and the hooks inside it) never changes
    // between renders of that component. Flipping shapes at one call site at
    // runtime is the one thing this API does not support.
    if (select) {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useFrameSyncSelect(getter, select, effectDeps)
    } else {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useFrameSyncSimple(getter, effectDeps)
    }
}

/** Simple mode: compare with Object.is. */
function useFrameSyncSimple<T>(getter: () => T, deps: readonly unknown[]): T {
    const getInitialValue = (): T => {
        try {
            return getter()
        } catch {
            return undefined as T
        }
    }

    const [value, setValue] = useState<T>(getInitialValue)
    const lastValueRef = useRef<T>(value)
    const getterRef = useRef(getter)

    getterRef.current = getter

    useEffect(() => {
        try {
            const initial = getterRef.current()
            lastValueRef.current = initial
            setValue(initial)
        } catch {
            // Getter failed, keep current value
        }

        // Local to this effect run: a ref shared across runs let the loop
        // from before a deps change see the new run's flag and keep going.
        let active = true
        let frame = 0

        const check = () => {
            if (!active) return

            try {
                const current = getterRef.current()
                if (!Object.is(current, lastValueRef.current)) {
                    lastValueRef.current = current
                    setValue(current)
                }
            } catch {
                // Getter might fail if object was destroyed: that's ok
            }

            if (active) frame = requestAnimationFrame(check)
        }

        frame = requestAnimationFrame(check)

        return () => {
            active = false
            cancelAnimationFrame(frame)
        }
    }, deps)

    return value
}

/** Selector mode: extract comparable values, always return fresh from getter. */
function useFrameSyncSelect<T>(
    getter: () => T,
    select: (value: T) => readonly unknown[],
    deps: readonly unknown[]
): T {
    const [, forceRender] = useReducer((x: number) => x + 1, 0)
    const getterRef = useRef(getter)
    const selectRef = useRef(select)
    const lastSelectedRef = useRef<readonly unknown[]>([])
    const initializedRef = useRef(false)

    getterRef.current = getter
    selectRef.current = select

    // Initialize dependency tracking on first render
    if (!initializedRef.current) {
        initializedRef.current = true
        try {
            const val = getter()
            lastSelectedRef.current = select(val)
        } catch {
            // Getter or select failed, keep empty deps
        }
    }

    useEffect(() => {
        try {
            const val = getterRef.current()
            lastSelectedRef.current = selectRef.current(val)
        } catch {
            // Getter or select failed
        }

        // Local to this effect run: a ref shared across runs let the loop
        // from before a deps change see the new run's flag and keep going.
        let active = true
        let frame = 0

        const check = () => {
            if (!active) return

            try {
                const current = getterRef.current()
                const selected = selectRef.current(current)
                const prev = lastSelectedRef.current
                const changed = selected.length !== prev.length ||
                    selected.some((val, i) => !Object.is(val, prev[i]))

                if (changed) {
                    lastSelectedRef.current = selected
                    forceRender()
                }
            } catch {
                // Getter or select might fail if object was destroyed
            }

            if (active) frame = requestAnimationFrame(check)
        }

        frame = requestAnimationFrame(check)

        return () => {
            active = false
            cancelAnimationFrame(frame)
        }
    }, deps)

    // Always read fresh from getter during render.
    // This ensures we return the latest proxy with current C# state.
    try {
        return getterRef.current()
    } catch {
        return undefined as T
    }
}

/**
 * @deprecated Use `useFrameSync` with a selector instead.
 *
 * `useFrameSyncWith` compares the value returned by the getter using a custom
 * equality function. However, this does NOT work with C# proxy objects because
 * the proxy reference is cached: you end up comparing the same object to itself.
 *
 * Instead, use `useFrameSync` with a selector that extracts comparable values:
 * ```ts
 * // Before (broken with C# proxies):
 * const pos = useFrameSyncWith(
 *     () => transform.position,
 *     (a, b) => a.x === b.x && a.y === b.y && a.z === b.z
 * )
 *
 * // After (works correctly):
 * const pos = useFrameSync(
 *     () => transform.position,
 *     (p) => [p.x, p.y, p.z]
 * )
 * ```
 */
export function useFrameSyncWith<T>(
    getter: () => T,
    isEqual: (a: T, b: T) => boolean,
    deps: readonly unknown[] = []
): T {
    const getInitialValue = (): T => {
        try {
            return getter()
        } catch {
            return undefined as T
        }
    }

    const [value, setValue] = useState<T>(getInitialValue)
    const lastValueRef = useRef<T>(value)
    const getterRef = useRef(getter)
    const isEqualRef = useRef(isEqual)

    getterRef.current = getter
    isEqualRef.current = isEqual

    useEffect(() => {
        try {
            const initial = getterRef.current()
            lastValueRef.current = initial
            setValue(initial)
        } catch {
            // Getter failed, keep current value
        }

        // Local to this effect run: a ref shared across runs let the loop
        // from before a deps change see the new run's flag and keep going.
        let active = true
        let frame = 0

        const check = () => {
            if (!active) return

            try {
                const current = getterRef.current()
                if (!isEqualRef.current(current, lastValueRef.current)) {
                    lastValueRef.current = current
                    setValue(current)
                }
            } catch {
                // Getter might fail if object was destroyed
            }

            if (active) frame = requestAnimationFrame(check)
        }

        frame = requestAnimationFrame(check)

        return () => {
            active = false
            cancelAnimationFrame(frame)
        }
    }, deps)

    return value
}

/**
 * Throttled version of useFrameSync that only checks at a specified interval.
 * Useful when you don't need per-frame updates and want to reduce overhead.
 *
 * @param getter: Function that returns the current value
 * @param intervalMs: How often to check for changes (in milliseconds)
 * @param deps: Optional dependency array
 *
 * @example
 * // Check every 100ms instead of every frame
 * const score = useThrottledSync(() => gameState.score, 100)
 */
export function useThrottledSync<T>(
    getter: () => T,
    intervalMs: number,
    deps: readonly unknown[] = []
): T {
    const getInitialValue = (): T => {
        try {
            return getter()
        } catch {
            return undefined as T
        }
    }

    const [value, setValue] = useState<T>(getInitialValue)
    const lastValueRef = useRef<T>(value)
    const getterRef = useRef(getter)

    getterRef.current = getter

    useEffect(() => {
        try {
            const initial = getterRef.current()
            lastValueRef.current = initial
            setValue(initial)
        } catch {
            // Getter failed, keep current value
        }

        const id = setInterval(() => {
            try {
                const current = getterRef.current()
                if (!Object.is(current, lastValueRef.current)) {
                    lastValueRef.current = current
                    setValue(current)
                }
            } catch {
                // Getter might fail if object was destroyed
            }
        }, intervalMs)

        return () => clearInterval(id)
    }, [...deps, intervalMs])

    return value
}

/**
 * Converts a C# collection (List<T>, array, etc.) to a JavaScript array.
 *
 * C# collections exposed through the OneJS proxy are not JS arrays: they
 * lack .map(), .filter(), and other array methods. This utility converts
 * them for use in React rendering.
 *
 * Supports objects with a `.Count` property (List<T>, IList) or a `.Length`
 * property (C# arrays). Returns an empty array for null/undefined input.
 *
 * @param collection: A C# collection, or null/undefined
 * @returns A JavaScript array containing the elements
 *
 * @example
 * // Map over a C# List in JSX
 * {toArray(inventory.Items).map(item => <ItemView key={item.Id} item={item} />)}
 *
 * @example
 * // Convert a C# array
 * const renderers = toArray(go.GetComponentsInChildren(CS.UnityEngine.Renderer))
 *
 * @example
 * // Safe with null: returns []
 * const npcs = toArray(currentPlace?.NPCs)
 *
 * @example
 * // With explicit type parameter
 * const items = toArray<Item>(questLog.ActiveQuests)
 */
export function toArray<T = unknown>(collection: unknown): T[] {
    if (collection == null) return []
    const col = collection as Record<string, unknown>
    const len = typeof col.Count === "number" ? col.Count
              : typeof col.Length === "number" ? col.Length
              : 0
    const result: T[] = []
    for (let i = 0; i < len; i++) {
        result.push((col as any)[i])
    }
    return result
}

/**
 * Event source descriptor for useEventSync: [sourceObject, eventName].
 * The eventName should NOT include the "add_" / "remove_" prefix.
 */
export type EventSource = [source: object, eventName: string]

/**
 * Syncs a value from C# to React state via event subscription instead of polling.
 * Zero work when nothing changes: the getter is only called when an event fires.
 *
 * Use this instead of `useFrameSync` when C# fires events on state change.
 * `useFrameSync` reads its getter every frame; `useEventSync` does zero work
 * between events.
 *
 * **Convention form**: Derives the getter and event name from a property name.
 * `useEventSync(source, "Health")` subscribes to `source.add_OnHealthChanged`
 * and reads `source.Health`. The C# side must have an event named `On{Prop}Changed`.
 *
 * **Explicit form**: User-provided getter and event descriptors.
 * Supports multiple event sources, static events, and derived state.
 *
 * If the source object can be null or change over time, pass it in deps:
 * `useEventSync(player, "Health", [player])`
 *
 * Events must fire on Unity's main thread (the normal case for MonoBehaviour methods).
 *
 * @example
 * // Convention: subscribes to player.add_OnHealthChanged, reads player.Health
 * const health = useEventSync(player, "Health")
 *
 * @example
 * // Convention with deps (required if source can change or start null)
 * const health = useEventSync(currentPlayer, "Health", [currentPlayer])
 *
 * @example
 * // Explicit: custom getter, multiple events
 * const itemCount = useEventSync(
 *     () => inventory.Items.Count,
 *     [[inventory, "OnItemAdded"], [inventory, "OnItemRemoved"]]
 * )
 *
 * @example
 * // Explicit: static events
 * const state = useEventSync(
 *     () => CS.GameManager.Score,
 *     [[CS.GameManager, "OnScoreChanged"]]
 * )
 */
export function useEventSync<T>(getter: () => T, events: EventSource[], deps?: readonly unknown[]): T
export function useEventSync<S extends object, K extends keyof S & string>(source: S | null | undefined, propertyName: K, deps?: readonly unknown[]): S[K]
export function useEventSync(source: object | null | undefined, propertyName: string, deps?: readonly unknown[]): unknown
export function useEventSync<T>(
    sourceOrGetter: object | null | undefined | (() => T),
    propOrEvents: string | EventSource[],
    depsOrNothing?: readonly unknown[]
): T {
    // Safe despite the conditional: a call site is written against one of the
    // two overloads and never switches shape between renders, and both
    // branches call the same hook with the same internal hook order anyway.
    // The form is told by the second argument: a C# type proxy is callable
    // (so `new` works), so a function first argument can still be a source.
    if (typeof propOrEvents !== "string") {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useEventSyncImpl(
            sourceOrGetter as () => T,
            propOrEvents as EventSource[],
            depsOrNothing ?? []
        )
    }

    const source = sourceOrGetter
    const propName = propOrEvents as string
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useEventSyncImpl(
        () => source ? (source as any)[propName] : undefined,
        source ? [[source, `On${propName}Changed`]] : [],
        depsOrNothing ?? []
    )
}

function describeSource(source: object): string {
    const typeName = (source as { __csType?: unknown }).__csType
    return typeof typeName === "string" && typeName ? typeName : "the source object"
}

function warnMissingEvent(source: object, eventName: string): void {
    console.warn(`useEventSync: ${describeSource(source)} has no event "${eventName}", so this value will never update. Declare \`public event Action ${eventName}\` in C#, or pass the event names explicitly: useEventSync(getter, [[source, "EventName"]]).`)
}

function errorMessage(error: unknown): string {
    return typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error)
}

/**
 * Whether C# failed a call because the type has no method by that name, as
 * QuickJSNative.Dispatch words it: "[QuickJS] Method not found: <Type>.<member>".
 * The container's EventSyncPlaymodeTests holds the two sides to the same text.
 */
function isMissingMethod(error: unknown, member: string): boolean {
    const message = errorMessage(error)
    return message.startsWith("[QuickJS] Method not found: ") && message.endsWith(`.${member}`)
}

/** Whether C# failed a read because the type has no such member, as Dispatch words it. */
function isMissingProperty(error: unknown): boolean {
    return errorMessage(error).startsWith("[QuickJS] Property not found: ")
}

const READ_FAILED: unique symbol = Symbol("READ_FAILED")

/**
 * Reads useEventSync's value. A member C# says is not there reads as
 * undefined, as it would on a plain object. Anything else the getter throws is
 * reported, once until a read succeeds again, so an event that fires every
 * frame does not repeat it.
 */
function readValue<T>(getter: () => T, failing: { current: boolean }): T | typeof READ_FAILED {
    try {
        const result = getter()
        failing.current = false
        return result
    } catch (error) {
        if (!isMissingProperty(error) && !failing.current) {
            failing.current = true
            console.error("useEventSync: reading the value threw, so it keeps the last value it read:", error)
        }
        return READ_FAILED
    }
}

function useEventSyncImpl<T>(
    getter: () => T,
    events: EventSource[],
    deps: readonly unknown[]
): T {
    const getterRef = useRef(getter)
    getterRef.current = getter
    const failing = useRef(false)

    const [value, setValue] = useState<T>(() => {
        const result = readValue(getter, failing)
        return result === READ_FAILED ? undefined as T : result
    })

    useEffect(() => {
        const handler = () => {
            const result = readValue(getterRef.current, failing)
            if (result !== READ_FAILED) setValue(result)
        }
        handler()

        const subscribed: EventSource[] = []
        for (const [source, eventName] of events) {
            const addName = `add_${eventName}`
            const addFn = (source as any)[addName]
            if (typeof addFn !== "function") {
                warnMissingEvent(source, eventName)
                continue
            }
            // A C# proxy hands back an add_ function for any name, so a missing
            // event fails only when it is called. Any other failure is the
            // event's own add accessor throwing, which is the user's to see.
            try {
                addFn(handler)
                subscribed.push([source, eventName])
            } catch (error) {
                if (isMissingMethod(error, addName)) warnMissingEvent(source, eventName)
                else console.error(`useEventSync: subscribing to "${eventName}" on ${describeSource(source)} threw, so this value will never update:`, error)
            }
        }

        return () => {
            for (const [source, eventName] of subscribed) {
                const removeFn = (source as any)[`remove_${eventName}`]
                if (typeof removeFn !== "function") continue
                try {
                    removeFn(handler)
                } catch (error) {
                    console.error(`useEventSync: unsubscribing from "${eventName}" on ${describeSource(source)} threw:`, error)
                }
            }
        }
    }, deps)

    return value
}

/**
 * Hands a value from the running code to the code that replaces it, so an edit while a game
 * runs does not start it over.
 *
 * `leave` is called when new code is about to take over, just before the old one is torn
 * down, and returns what to hand on: plain data, not an instance of a class. Return undefined
 * to hand on nothing. In the new code the hook returns that value on the first render, and
 * undefined when there is none, as at any ordinary start.
 *
 * Numbers, strings and plain objects in `useState` and `useRef` are kept without this. It is
 * for the rest: an object of your own, a simulation, the clock of a run.
 *
 * Kept by `key` and not by place, so it survives adding a hook or moving the component. A
 * component that first appears more than five seconds after the new code started gets nothing.
 *
 * @example
 * const left = useKept("ride", () => riding ? ride.current.save() : undefined)
 * const ride = useRef<Ride>(null!)
 * ride.current ??= left ? Ride.from(left) : new Ride()
 */
export function useKept<T>(key: string, leave: () => T | undefined): T | undefined {
    const latest = useRef(leave)
    latest.current = leave
    // A memo, not state: kept state would start this from what the code before last left.
    const left = useMemo(() => leftUnder(key) as T | undefined, [key])
    useLayoutEffect(() => {
        leftTaken(key)
        return onLeave(key, () => latest.current())
    }, [key])
    return left
}
