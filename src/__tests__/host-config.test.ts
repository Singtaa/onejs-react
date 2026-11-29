/**
 * Tests for host-config.ts: the React reconciler implementation
 *
 * Tests cover:
 * - Instance creation (createInstance)
 * - Style property application and cleanup
 * - ClassName management (add/remove/update)
 * - Event handler registration
 * - Component-specific props (text, value, label)
 * - Child management (appendChild, insertBefore, removeChild)
 */

import { describe, it, expect, vi } from "vitest";
// The element operations, seen as the reconciler sees them (renderer.ts).
import { hostConfig as elementOps, type Instance } from "onejs-elements/host-config";
import type { OurHostConfig } from "../our-host-config";
const hostConfig = elementOps as unknown as OurHostConfig;
import { MockVisualElement, MockLength, MockColor, MockShaderEffectElement, getEventAPI } from "./mocks";
import type { BaseProps, ViewStyle } from "../types";

// Props type that includes component-specific properties for testing
type TestProps = BaseProps & {
    text?: string;
    value?: unknown;
    label?: string;
};

// Helper to extract value from style (handles both raw values and MockLength/MockColor)
function getStyleValue(style: unknown): unknown {
    if (style instanceof MockLength) return style.value;
    if (style instanceof MockColor) return style;
    return style;
}

// Type-safe wrapper for createInstance (accepts extra args for backward compat)
function createInstance(type: string, props: TestProps, ..._extra: unknown[]): Instance {
    return hostConfig.createInstance(type, props as BaseProps, {} as any, null as any, null);
}

// Type-safe wrapper for commitUpdate (accepts extra args for backward compat)
function commitUpdate(instance: Instance, type: string, oldProps: TestProps, newProps: TestProps, ..._extra: unknown[]): void {
    (hostConfig.commitUpdate as any)(instance, type, oldProps as BaseProps, newProps as BaseProps, null);
}

// Type-safe wrapper to get element as MockVisualElement for assertions
function getMockElement(instance: Instance): MockVisualElement {
    return instance.element as unknown as MockVisualElement;
}

// Type-safe wrappers for hostConfig methods that may be undefined
const appendChild = hostConfig.appendChild!;
const appendInitialChild = hostConfig.appendInitialChild!;
const insertBefore = hostConfig.insertBefore!;
const removeChild = hostConfig.removeChild!;
const appendChildToContainer = hostConfig.appendChildToContainer!;
const removeChildFromContainer = hostConfig.removeChildFromContainer!;
const clearContainer = hostConfig.clearContainer!;
const hideInstance = hostConfig.hideInstance!;
const unhideInstance = hostConfig.unhideInstance!;
const hideTextInstance = hostConfig.hideTextInstance!;
const unhideTextInstance = hostConfig.unhideTextInstance!;
const commitTextUpdate = hostConfig.commitTextUpdate!;
const prepareUpdate = hostConfig.prepareUpdate!;

// Type-safe wrapper for createTextInstance
function createTextInstance(text: string): Instance {
    return hostConfig.createTextInstance(text, {} as any, null as any, null as any);
}

describe('host-config', () => {
    describe('createInstance', () => {
        it('creates a VisualElement for ojs-view', () => {
            const instance = createInstance('ojs-view', {});

            expect(instance).toBeDefined();
            expect(instance.type).toBe('ojs-view');
            expect(instance.element).toBeInstanceOf(MockVisualElement);
            expect(instance.eventHandlers).toBeInstanceOf(Map);
            expect(instance.appliedStyle).toBeInstanceOf(Map);
        });

        it('creates a Label for ojs-label', () => {
            const instance = createInstance('ojs-label', { text: 'Hello' });

            expect(instance.type).toBe('ojs-label');
            expect(instance.element.text).toBe('Hello');
        });

        it('creates a Button for ojs-button', () => {
            const instance = createInstance('ojs-button', { text: 'Click me' });

            expect(instance.type).toBe('ojs-button');
            expect(instance.element.text).toBe('Click me');
        });

        it('creates a TextField for ojs-textfield', () => {
            const instance = createInstance('ojs-textfield', { value: 'test' });

            expect(instance.type).toBe('ojs-textfield');
            expect(instance.element.value).toBe('test');
        });

        it('creates a Toggle for ojs-toggle', () => {
            const instance = createInstance('ojs-toggle', { value: true, label: 'Enable' });

            expect(instance.type).toBe('ojs-toggle');
            expect(instance.element.value).toBe(true);
            expect(instance.element.label).toBe('Enable');
        });

        it('throws for unknown element type', () => {
            expect(() => {
                createInstance('unknown-type', {});
            }).toThrow('Unknown element type: unknown-type');
        });

        it('forwards the focusable prop to the element', () => {
            const instance = createInstance('ojs-view', { focusable: true } as TestProps);
            expect((instance.element as unknown as { focusable: boolean }).focusable).toBe(true);
        });

        it('forwards focusable=false explicitly', () => {
            const instance = createInstance('ojs-button', { focusable: false } as TestProps);
            expect((instance.element as unknown as { focusable: boolean }).focusable).toBe(false);
        });

        it('does not set focusable when prop is omitted', () => {
            const instance = createInstance('ojs-view', {});
            expect((instance.element as unknown as { focusable?: boolean }).focusable).toBeUndefined();
        });

        it('applies disabled=true by calling SetEnabled(false)', () => {
            const instance = createInstance('ojs-button', { disabled: true } as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(false);
        });

        it('applies disabled=false by calling SetEnabled(true)', () => {
            const instance = createInstance('ojs-button', { disabled: false } as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(true);
        });

        it('leaves element enabled by default when disabled prop is omitted', () => {
            const instance = createInstance('ojs-view', {});
            expect(getMockElement(instance).enabledSelf).toBe(true);
        });

        it('forwards the name prop to the element (USS #id selectors / Debugger)', () => {
            const instance = createInstance('ojs-view', { name: 'my-panel' } as TestProps);
            expect(getMockElement(instance).name).toBe('my-panel');
        });

        it('leaves name empty by default when the prop is omitted', () => {
            const instance = createInstance('ojs-view', {});
            expect(getMockElement(instance).name).toBe('');
        });
    });

    describe('style application', () => {
        it('applies style properties on creation', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { width: 100, height: 50, backgroundColor: 'red' } },
                null as any,
                null,
                null
            );

            // Length properties are now wrapped in MockLength
            expect(getStyleValue(instance.element.style.width)).toBe(100);
            expect(getStyleValue(instance.element.style.height)).toBe(50);
            // Color properties are now wrapped in MockColor
            expect(instance.element.style.backgroundColor).toBeInstanceOf(MockColor);
        });

        // USS filter functions (filter from Unity 6.3, backdropFilter from 6.6) go
        // to C# as written: StyleBridge reads the text into Unity's filter list.
        it('sends filter and backdropFilter through as USS text', () => {
            const style: ViewStyle = { filter: 'blur(4px) grayscale(50%)', backdropFilter: 'blur(6px)' };
            const instance = createInstance('ojs-view', { style }, null as any, null, null);

            expect(instance.element.style.filter).toBe('blur(4px) grayscale(50%)');
            expect(instance.element.style.backdropFilter).toBe('blur(6px)');
        });

        it('tracks applied style keys', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { width: 100, height: 50 } },
                null as any,
                null,
                null
            );

            expect(instance.appliedStyle.has('width')).toBe(true);
            expect(instance.appliedStyle.has('height')).toBe(true);
            expect(instance.appliedStyle.has('backgroundColor')).toBe(false);
        });

        it('expands shorthand padding to individual properties', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { padding: 10 } },
                null as any,
                null,
                null
            );

            expect(getStyleValue(instance.element.style.paddingTop)).toBe(10);
            expect(getStyleValue(instance.element.style.paddingRight)).toBe(10);
            expect(getStyleValue(instance.element.style.paddingBottom)).toBe(10);
            expect(getStyleValue(instance.element.style.paddingLeft)).toBe(10);
            expect(instance.appliedStyle.has('paddingTop')).toBe(true);
        });

        it('expands shorthand margin to individual properties', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { margin: 20 } },
                null as any,
                null,
                null
            );

            expect(getStyleValue(instance.element.style.marginTop)).toBe(20);
            expect(getStyleValue(instance.element.style.marginRight)).toBe(20);
            expect(getStyleValue(instance.element.style.marginBottom)).toBe(20);
            expect(getStyleValue(instance.element.style.marginLeft)).toBe(20);
        });

        it('expands shorthand borderRadius', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { borderRadius: 8 } },
                null as any,
                null,
                null
            );

            expect(getStyleValue(instance.element.style.borderTopLeftRadius)).toBe(8);
            expect(getStyleValue(instance.element.style.borderTopRightRadius)).toBe(8);
            expect(getStyleValue(instance.element.style.borderBottomRightRadius)).toBe(8);
            expect(getStyleValue(instance.element.style.borderBottomLeftRadius)).toBe(8);
        });
    });

    describe('style updates send only what changed', () => {
        function spyApplyStyles() {
            const bridge = (globalThis as any).CS.OneJS.StyleBridge;
            return vi.spyOn(bridge, 'ApplyStyles');
        }
        const sentKeys = (spy: ReturnType<typeof spyApplyStyles>) =>
            spy.mock.calls.flatMap(([, styles]) => Object.keys(styles as object)).sort();

        it('builds a typical style without a C# constructor call', () => {
            const UIE = (globalThis as any).CS.UnityEngine.UIElements;
            const UE = (globalThis as any).CS.UnityEngine;
            const crossing = () => { throw new Error('C# constructor called'); };
            UIE.Length = crossing;
            UE.Color = crossing;
            const spy = spyApplyStyles();

            const card = { style: { width: '50%', height: 'auto', padding: 12, borderRadius: 6, borderColor: '#333', backgroundColor: 'rgba(0,0,0,0.5)', color: 'white', flexDirection: 'row', fontSize: 14 } } as TestProps;
            const instance = createInstance('ojs-view', card);
            commitUpdate(instance, 'ojs-view', card, { style: { ...card.style, backgroundColor: 'red' } } as TestProps);

            // One crossing for the mount, one for the update
            expect(spy).toHaveBeenCalledTimes(2);
            expect(getStyleValue(instance.element.style.width)).toBe(50);
        });

        it('sends only the keys whose values changed', () => {
            const before = { style: { width: 100, height: 50, color: 'red' } };
            const instance = createInstance('ojs-view', before);
            const spy = spyApplyStyles();

            commitUpdate(instance, 'ojs-view', before, { style: { width: 100, height: 60, color: 'red' } });
            expect(sentKeys(spy)).toEqual(['height']);
        });

        it('clears a removed key without sending the rest again', () => {
            const before = { style: { width: 100, height: 50 } };
            const instance = createInstance('ojs-view', before);
            const spy = spyApplyStyles();

            commitUpdate(instance, 'ojs-view', before, { style: { width: 100 } });
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy.mock.calls[0][1]).toEqual({ height: null });
            expect(instance.element.style.height).toBeUndefined();
            expect(getStyleValue(instance.element.style.width)).toBe(100);
        });

        it('keeps a longhand that overrides its shorthand when only the shorthand changes', () => {
            const before = { style: { padding: 8, paddingTop: 4 } };
            const instance = createInstance('ojs-view', before);
            expect(getStyleValue(instance.element.style.paddingTop)).toBe(4);
            const spy = spyApplyStyles();

            commitUpdate(instance, 'ojs-view', before, { style: { padding: 10, paddingTop: 4 } });
            expect(sentKeys(spy)).toEqual(['paddingBottom', 'paddingLeft', 'paddingRight']);
            expect(getStyleValue(instance.element.style.paddingTop)).toBe(4);
            expect(getStyleValue(instance.element.style.paddingLeft)).toBe(10);
        });

        it('sends the shorthand value to a longhand whose override was removed', () => {
            const before = { style: { padding: 8, paddingTop: 4 } };
            const instance = createInstance('ojs-view', before);
            const spy = spyApplyStyles();

            commitUpdate(instance, 'ojs-view', before, { style: { padding: 8 } });
            expect(sentKeys(spy)).toEqual(['paddingTop']);
            expect(getStyleValue(instance.element.style.paddingTop)).toBe(8);
        });
    });

    describe('style updates (commitUpdate)', () => {
        it('updates style properties', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { width: 100 } },
                null as any,
                null,
                null
            );

            // Simulate React calling commitUpdate
            commitUpdate(
                instance,
                'ojs-view',
                { style: { width: 100 } },
                { style: { width: 200 } },
                null as any
            );

            expect(getStyleValue(instance.element.style.width)).toBe(200);
        });

        // A removed key goes to StyleBridge as null, in the same batch as the keys
        // that changed: StyleBridge clears it to the Null keyword, so the sheet's
        // value shows again. Assigning undefined through element.style instead set
        // the property's default (width 0, opacity 0, an empty filter) and threw
        // for a key this Unity lacks, which unmounted the app.
        it('clears a removed key through StyleBridge as null, in one crossing with the changes', () => {
            const instance = createInstance('ojs-view', { style: { width: 100, height: 50 } });
            const element = getMockElement(instance);
            let reads = 0;
            const style = element.style;
            Object.defineProperty(element, 'style', { get: () => { reads++; return style; }, configurable: true });
            const bridge = (globalThis as any).CS.OneJS.StyleBridge;
            const apply = vi.spyOn(bridge, 'ApplyStyles').mockImplementation(() => {});

            commitUpdate(instance, 'ojs-view', { style: { width: 100, height: 50 } }, { style: { width: 200, height: 50 } });
            commitUpdate(instance, 'ojs-view', { style: { width: 200, height: 50 } }, { style: { width: 300 } });

            expect(reads).toBe(0);
            expect(apply).toHaveBeenCalledTimes(2);
            const removal = apply.mock.calls[1][1] as Record<string, unknown>;
            expect(removal).toHaveProperty('height', null);
            expect(Object.keys(removal).sort()).toEqual(['height', 'width']);
            apply.mockRestore();
        });

        it('clears removed style properties', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { width: 100, height: 50, backgroundColor: 'red' } },
                null as any,
                null,
                null
            );

            // Update: remove width and backgroundColor, keep height
            commitUpdate(
                instance,
                'ojs-view',
                { style: { width: 100, height: 50, backgroundColor: 'red' } },
                { style: { height: 75 } },
                null as any
            );

            expect(instance.element.style.width).toBeUndefined();
            expect(instance.element.style.backgroundColor).toBeUndefined();
            expect(getStyleValue(instance.element.style.height)).toBe(75);
        });

        it('clears expanded shorthand properties when shorthand is removed', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { padding: 10, width: 100 } },
                null as any,
                null,
                null
            );

            // Remove padding shorthand
            commitUpdate(
                instance,
                'ojs-view',
                { style: { padding: 10, width: 100 } },
                { style: { width: 100 } },
                null as any
            );

            expect(instance.element.style.paddingTop).toBeUndefined();
            expect(instance.element.style.paddingRight).toBeUndefined();
            expect(instance.element.style.paddingBottom).toBeUndefined();
            expect(instance.element.style.paddingLeft).toBeUndefined();
            expect(getStyleValue(instance.element.style.width)).toBe(100);
        });

        it('clears all styles when style prop becomes undefined', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { width: 100, height: 50 } },
                null as any,
                null,
                null
            );

            commitUpdate(
                instance,
                'ojs-view',
                { style: { width: 100, height: 50 } },
                {},
                null as any
            );

            expect(instance.element.style.width).toBeUndefined();
            expect(instance.element.style.height).toBeUndefined();
        });

        it('updates appliedStyle after style change', () => {
            const instance = createInstance(
                'ojs-view',
                { style: { width: 100 } },
                null as any,
                null,
                null
            );

            expect(instance.appliedStyle.has('width')).toBe(true);
            expect(instance.appliedStyle.has('height')).toBe(false);

            commitUpdate(
                instance,
                'ojs-view',
                { style: { width: 100 } },
                { style: { height: 50 } },
                null as any
            );

            expect(instance.appliedStyle.has('width')).toBe(false);
            expect(instance.appliedStyle.has('height')).toBe(true);
        });

        it('updates focusable when the prop changes', () => {
            const instance = createInstance('ojs-view', { focusable: false } as TestProps);
            expect((instance.element as unknown as { focusable: boolean }).focusable).toBe(false);

            commitUpdate(instance, 'ojs-view', { focusable: false } as TestProps, { focusable: true } as TestProps);
            expect((instance.element as unknown as { focusable: boolean }).focusable).toBe(true);
        });

        it('does not clobber focusable when the prop becomes undefined', () => {
            // Removing the prop should leave the element's current state alone,
            // so element-specific defaults (Button etc.) remain intact.
            const instance = createInstance('ojs-button', { focusable: true } as TestProps);
            expect((instance.element as unknown as { focusable: boolean }).focusable).toBe(true);

            commitUpdate(instance, 'ojs-button', { focusable: true } as TestProps, {} as TestProps);
            expect((instance.element as unknown as { focusable: boolean }).focusable).toBe(true);
        });

        it('updates disabled when the prop changes', () => {
            const instance = createInstance('ojs-button', { disabled: false } as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(true);

            commitUpdate(instance, 'ojs-button', { disabled: false } as TestProps, { disabled: true } as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(false);

            commitUpdate(instance, 'ojs-button', { disabled: true } as TestProps, { disabled: false } as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(true);
        });

        it('restores disabled to enabled when prop is removed', () => {
            // Unlike focusable, every VisualElement starts enabled by default,
            // so removing `disabled={true}` must call SetEnabled(true) to
            // restore the element rather than leaving it stuck disabled.
            const instance = createInstance('ojs-button', { disabled: true } as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(false);

            commitUpdate(instance, 'ojs-button', { disabled: true } as TestProps, {} as TestProps);
            expect(getMockElement(instance).enabledSelf).toBe(true);
        });

        it('updates name when the prop changes', () => {
            const instance = createInstance('ojs-view', { name: 'first' } as TestProps);
            expect(getMockElement(instance).name).toBe('first');

            commitUpdate(instance, 'ojs-view', { name: 'first' } as TestProps, { name: 'second' } as TestProps);
            expect(getMockElement(instance).name).toBe('second');
        });

        it('resets name to empty string when the prop is removed', () => {
            const instance = createInstance('ojs-view', { name: 'first' } as TestProps);
            expect(getMockElement(instance).name).toBe('first');

            commitUpdate(instance, 'ojs-view', { name: 'first' } as TestProps, {} as TestProps);
            expect(getMockElement(instance).name).toBe('');
        });
    });

    describe('className management', () => {
        it('applies className on creation', () => {
            const instance = createInstance(
                'ojs-view',
                { className: 'foo bar' },
                null as any,
                null,
                null
            );

            const el = getMockElement(instance);
            expect(el.hasClass('foo')).toBe(true);
            expect(el.hasClass('bar')).toBe(true);
        });

        it('escapes a breakpoint prefix the way the Tailwind generator does', () => {
            // A USS class cannot start with a digit, so the generator writes
            // 2xl:p-4 as _2xl_c_p-4. The element has to carry that same name.
            const instance = createInstance(
                'ojs-view',
                { className: '2xl:p-4 md:p-2' },
                null as any,
                null,
                null
            );

            const el = getMockElement(instance);
            expect(el.hasClass('_2xl_c_p-4')).toBe(true);
            expect(el.hasClass('md_c_p-2')).toBe(true);
        });

        it('handles multiple spaces in className', () => {
            const instance = createInstance(
                'ojs-view',
                { className: 'foo   bar  baz' },
                null as any,
                null,
                null
            );

            const el = getMockElement(instance);
            expect(el.hasClass('foo')).toBe(true);
            expect(el.hasClass('bar')).toBe(true);
            expect(el.hasClass('baz')).toBe(true);
        });

        it('selectively adds new classes on update', () => {
            const instance = createInstance(
                'ojs-view',
                { className: 'foo bar' },
                null as any,
                null,
                null
            );

            commitUpdate(
                instance,
                'ojs-view',
                { className: 'foo bar' },
                { className: 'foo bar baz' },
                null as any
            );

            const el = getMockElement(instance);
            expect(el.hasClass('foo')).toBe(true);
            expect(el.hasClass('bar')).toBe(true);
            expect(el.hasClass('baz')).toBe(true);
        });

        it('selectively removes old classes on update', () => {
            const instance = createInstance(
                'ojs-view',
                { className: 'foo bar baz' },
                null as any,
                null,
                null
            );

            commitUpdate(
                instance,
                'ojs-view',
                { className: 'foo bar baz' },
                { className: 'foo' },
                null as any
            );

            const el = getMockElement(instance);
            expect(el.hasClass('foo')).toBe(true);
            expect(el.hasClass('bar')).toBe(false);
            expect(el.hasClass('baz')).toBe(false);
        });

        it('handles complete className replacement', () => {
            const instance = createInstance(
                'ojs-view',
                { className: 'old-class' },
                null as any,
                null,
                null
            );

            commitUpdate(
                instance,
                'ojs-view',
                { className: 'old-class' },
                { className: 'new-class' },
                null as any
            );

            const el = getMockElement(instance);
            expect(el.hasClass('old-class')).toBe(false);
            expect(el.hasClass('new-class')).toBe(true);
        });

        it('removes all classes when className becomes undefined', () => {
            const instance = createInstance(
                'ojs-view',
                { className: 'foo bar' },
                null as any,
                null,
                null
            );

            commitUpdate(
                instance,
                'ojs-view',
                { className: 'foo bar' },
                {},
                null as any
            );

            const el = getMockElement(instance);
            expect(el.hasClass('foo')).toBe(false);
            expect(el.hasClass('bar')).toBe(false);
        });

        // Each class added or removed was its own crossing
        it('sends an update as one UpdateClasses call, with what went and what came', () => {
            const instance = createInstance('ojs-view', { className: 'a b c' });
            const el = getMockElement(instance);
            const bridge = (globalThis as any).CS.OneJS.StyleBridge;
            const update = vi.spyOn(bridge, 'UpdateClasses');

            commitUpdate(instance, 'ojs-view', { className: 'a b c' }, { className: 'a d e' });

            expect(update).toHaveBeenCalledTimes(1);
            expect(update.mock.calls[0].slice(1)).toEqual([['b', 'c'], ['d', 'e']]);
            for (const cls of ['a', 'd', 'e']) expect(el.ClassListContains(cls)).toBe(true);
            for (const cls of ['b', 'c']) expect(el.ClassListContains(cls)).toBe(false);
            update.mockRestore();
        });

        it('sends nothing when the classes are the same in another order', () => {
            const instance = createInstance('ojs-view', { className: 'a b' });
            const update = vi.spyOn((globalThis as any).CS.OneJS.StyleBridge, 'UpdateClasses');

            commitUpdate(instance, 'ojs-view', { className: 'a b' }, { className: 'b  a' });

            expect(update).not.toHaveBeenCalled();
            update.mockRestore();
        });
    });

    describe('event handlers', () => {
        it('registers onClick handler on creation', () => {
            const handler = vi.fn();
            const instance = createInstance(
                'ojs-button',
                { onClick: handler },
                null as any,
                null,
                null
            );

            const eventAPI = getEventAPI();
            expect(eventAPI.addEventListener).toHaveBeenCalledWith(
                instance.element,
                'click',
                handler
            );
            expect(instance.eventHandlers.get('click')).toBe(handler);
        });

        it('registers multiple event handlers', () => {
            const onClick = vi.fn();
            const onPointerDown = vi.fn();
            const instance = createInstance(
                'ojs-view',
                { onClick, onPointerDown },
                null as any,
                null,
                null
            );

            const eventAPI = getEventAPI();
            expect(eventAPI.addEventListener).toHaveBeenCalledWith(
                instance.element,
                'click',
                onClick
            );
            expect(eventAPI.addEventListener).toHaveBeenCalledWith(
                instance.element,
                'pointerdown',
                onPointerDown
            );
        });

        it('removes event handler on update', () => {
            const handler = vi.fn();
            const instance = createInstance(
                'ojs-button',
                { onClick: handler },
                null as any,
                null,
                null
            );

            // Clear mock to track only update calls
            const eventAPI = getEventAPI();
            eventAPI.addEventListener.mockClear();
            eventAPI.removeEventListener.mockClear();

            commitUpdate(
                instance,
                'ojs-button',
                { onClick: handler },
                {},
                null as any
            );

            expect(eventAPI.removeEventListener).toHaveBeenCalledWith(
                instance.element,
                'click',
                handler
            );
            expect(instance.eventHandlers.has('click')).toBe(false);
        });

        it('replaces event handler on update', () => {
            const oldHandler = vi.fn();
            const newHandler = vi.fn();
            const instance = createInstance(
                'ojs-button',
                { onClick: oldHandler },
                null as any,
                null,
                null
            );

            const eventAPI = getEventAPI();
            eventAPI.addEventListener.mockClear();
            eventAPI.removeEventListener.mockClear();

            commitUpdate(
                instance,
                'ojs-button',
                { onClick: oldHandler },
                { onClick: newHandler },
                null as any
            );

            expect(eventAPI.removeEventListener).toHaveBeenCalledWith(
                instance.element,
                'click',
                oldHandler
            );
            expect(eventAPI.addEventListener).toHaveBeenCalledWith(
                instance.element,
                'click',
                newHandler
            );
            expect(instance.eventHandlers.get('click')).toBe(newHandler);
        });
    });

    describe('child management', () => {
        it('appendChild adds child to parent', () => {
            const parent = createInstance('ojs-view', {});
            const child = createInstance('ojs-label', { text: 'Hello' });

            appendChild(parent, child);

            const parentEl = getMockElement(parent);
            expect(parentEl.children).toContain(child.element);
        });

        it('appendInitialChild adds child during initial render', () => {
            const parent = createInstance('ojs-view', {});
            const child = createInstance('ojs-label', {});

            appendInitialChild(parent, child);

            const parentEl = getMockElement(parent);
            expect(parentEl.children).toContain(child.element);
        });

        it('insertBefore inserts child at correct position', () => {
            const parent = createInstance('ojs-view', {});
            const child1 = createInstance('ojs-label', { text: '1' });
            const child2 = createInstance('ojs-label', { text: '2' });
            const child3 = createInstance('ojs-label', { text: '3' });

            appendChild(parent, child1);
            appendChild(parent, child3);
            insertBefore(parent, child2, child3);

            const parentEl = getMockElement(parent);
            expect(parentEl.children[0]).toBe(child1.element);
            expect(parentEl.children[1]).toBe(child2.element);
            expect(parentEl.children[2]).toBe(child3.element);
        });

        it('insertBefore moving an existing child before a trailing sibling does not overshoot', () => {
            // Reproduces the keyed-array-next-to-static-sibling reorder bug.
            // React reorders [a, b, static] -> [b, a, static] by giving the reused
            // child `a` a Placement and committing insertBefore(parent, a, static).
            // Unity's Insert(i, child) removes the child *before* placing it at i, so a
            // naive IndexOf(static) + Insert overshoots and lands `a` past `static`.
            const parent = createInstance('ojs-view', {});
            const a = createInstance('ojs-label', { text: 'a' });
            const b = createInstance('ojs-label', { text: 'b' });
            const staticSibling = createInstance('ojs-button', { text: 'STATIC' });

            appendChild(parent, a);
            appendChild(parent, b);
            appendChild(parent, staticSibling);

            // React moves `a` to sit right before the (unchanged) static sibling.
            insertBefore(parent, a, staticSibling);

            const parentEl = getMockElement(parent);
            expect(parentEl.children.map((c) => c.text)).toEqual(['b', 'a', 'STATIC']);
        });

        it('insertBefore moving an existing child after another keeps order', () => {
            // The mirror case: child currently sits *after* beforeChild. Removal does
            // not shift beforeChild, so the index must not be decremented.
            const parent = createInstance('ojs-view', {});
            const a = createInstance('ojs-label', { text: 'a' });
            const b = createInstance('ojs-label', { text: 'b' });
            const c = createInstance('ojs-label', { text: 'c' });

            appendChild(parent, a);
            appendChild(parent, b);
            appendChild(parent, c);

            // Move `c` to sit right before `b`: [a, b, c] -> [a, c, b].
            insertBefore(parent, c, b);

            const parentEl = getMockElement(parent);
            expect(parentEl.children.map((el) => el.text)).toEqual(['a', 'c', 'b']);
        });

        it('removeChild removes child from parent', () => {
            const parent = createInstance('ojs-view', {});
            const child = createInstance('ojs-label', {});

            appendChild(parent, child);
            removeChild(parent, child);

            const parentEl = getMockElement(parent);
            expect(parentEl.children).not.toContain(child.element);
        });

        it('removeChild cleans up event listeners', () => {
            const handler = vi.fn();
            const parent = createInstance('ojs-view', {});
            const child = createInstance('ojs-button', { onClick: handler });

            appendChild(parent, child);

            const eventAPI = getEventAPI();
            eventAPI.removeAllEventListeners.mockClear();

            removeChild(parent, child);

            expect(eventAPI.removeAllEventListeners).toHaveBeenCalledWith(child.element);
        });
    });

    describe('container operations', () => {
        it('appendChildToContainer adds child to container', () => {
            const container = new MockVisualElement('Container');
            const child = createInstance('ojs-view', {});

            appendChildToContainer(container as any, child);

            expect(container.children).toContain(child.element);
        });

        it('removeChildFromContainer removes child and cleans up events', () => {
            const container = new MockVisualElement('Container');
            const handler = vi.fn();
            const child = createInstance('ojs-button', { onClick: handler });

            appendChildToContainer(container as any, child);

            const eventAPI = getEventAPI();
            eventAPI.removeAllEventListeners.mockClear();

            removeChildFromContainer(container as any, child);

            expect(container.children).not.toContain(child.element);
            expect(eventAPI.removeAllEventListeners).toHaveBeenCalledWith(child.element);
        });

        it('clearContainer removes all children', () => {
            const container = new MockVisualElement('Container');
            const child1 = createInstance('ojs-view', {});
            const child2 = createInstance('ojs-view', {});

            appendChildToContainer(container as any, child1);
            appendChildToContainer(container as any, child2);

            expect(container.childCount).toBe(2);

            clearContainer(container as any);

            expect(container.childCount).toBe(0);
        });
    });

    describe('text instances', () => {
        it('createTextInstance creates a TextElement with text', () => {
            const textInstance = createTextInstance('Hello World');

            expect(textInstance.type).toBe('text');
            expect(textInstance.element.__csType).toBe('UnityEngine.UIElements.TextElement');
            expect(textInstance.element.text).toBe('Hello World');
            expect(textInstance.appliedStyle).toBeInstanceOf(Map);
        });

        it('commitTextUpdate updates the text', () => {
            const textInstance = createTextInstance('Old text');

            commitTextUpdate(textInstance, 'Old text', 'New text');

            expect(textInstance.element.text).toBe('New text');
        });

        // Each read or write of element.text is a crossing on a real bridge
        function countText(element: unknown) {
            const counts = { reads: 0, writes: 0 };
            let value = (element as { text: string }).text;
            Object.defineProperty(element, 'text', {
                get: () => { counts.reads++; return value; },
                set: (v: string) => { counts.writes++; value = v; },
                configurable: true,
            });
            return counts;
        }

        it('a merged text update tells only the parent, once, and reads nothing back', () => {
            const parent = createInstance('ojs-text', {});
            const a = createTextInstance('score ');
            const b = createTextInstance('1');
            appendInitialChild(parent, a);
            appendInitialChild(parent, b);
            expect(getMockElement(parent).text).toBe('score 1');

            const parentCounts = countText(parent.element);
            const aCounts = countText(a.element);
            const bCounts = countText(b.element);
            commitTextUpdate(b, '1', '2');

            expect(getMockElement(parent).text).toBe('score 2');
            expect(parentCounts).toEqual({ reads: 1, writes: 1 }); // the read is the assertion's
            expect(aCounts).toEqual({ reads: 0, writes: 0 });
            expect(bCounts).toEqual({ reads: 0, writes: 0 });
        });

        // A merged text is drawn by its parent's text: making it an element of
        // its own cost two crossings (construct, set text) for nothing
        it('a merged text makes no element until it is unmerged', () => {
            const parent = createInstance('ojs-text', {});
            const a = createTextInstance('score ');
            const b = createTextInstance('1');
            appendInitialChild(parent, a);
            appendInitialChild(parent, b);
            commitTextUpdate(b, '1', '2');
            removeChild(parent, a);

            expect(a.textElement).toBeUndefined();
            expect(b.textElement).toBeUndefined();
            expect(getMockElement(parent).text).toBe('2');

            appendChild(parent, createInstance('ojs-view', {}));

            expect(b.textElement).toBeDefined();
            expect(b.element.text).toBe('2');
            expect(getMockElement(parent).children[0]).toBe(b.element);
        });

        it('a text beside an element is made with its text when placed', () => {
            const parent = createInstance('ojs-view', {});
            const t = createTextInstance('hi');
            expect(t.textElement).toBeUndefined();

            appendInitialChild(parent, t);

            expect(getMockElement(parent).children).toContain(t.textElement);
            expect(t.textElement?.text).toBe('hi');
        });

        it('a text made while merged is told the text it missed when unmerged', () => {
            const parent = createInstance('ojs-text', {});
            const t = createTextInstance('old');
            appendInitialChild(parent, t);
            void t.element; // asking for it makes it, with the text it has now
            commitTextUpdate(t, 'old', 'new');

            appendChild(parent, createInstance('ojs-view', {}));

            expect(t.element.text).toBe('new');
        });

        it('an unmerged text child carries the text it was given while merged', () => {
            const parent = createInstance('ojs-text', {});
            const t = createTextInstance('old');
            appendInitialChild(parent, t);
            commitTextUpdate(t, 'old', 'new');

            appendChild(parent, createInstance('ojs-view', {}));

            expect(getMockElement(parent).children).toContain(t.element);
            expect(t.element.text).toBe('new');
            expect(getMockElement(parent).text).toBe('');
        });

        // React moves a text without removing it first, as when keyed fragments
        // holding texts are reordered: [a, b, c] to [c, a, b] places a and b again
        it('a merged text moved before a sibling shows once, in its new place', () => {
            const parent = createInstance('ojs-text', {});
            const [a, b, c] = ['a', 'b', 'c'].map(t => createTextInstance(t));
            for (const t of [a, b, c]) appendInitialChild(parent, t);

            appendChild(parent, a);
            appendChild(parent, b);
            expect(getMockElement(parent).text).toBe('cab');

            insertBefore(parent, b, c);
            expect(getMockElement(parent).text).toBe('bca');
        });

        it('a moved merged text unmerges once, in its new place', () => {
            const parent = createInstance('ojs-text', {});
            const [a, b] = ['a', 'b'].map(t => createTextInstance(t));
            appendInitialChild(parent, a);
            appendInitialChild(parent, b);
            insertBefore(parent, b, a);

            appendChild(parent, createInstance('ojs-view', {}));

            const children = getMockElement(parent).children;
            expect(children.slice(0, 2)).toEqual([b.element, a.element]);
            expect(children).toHaveLength(3);
        });
    });

    describe('visibility', () => {
        it('hideInstance sets display to DisplayStyle.None', () => {
            const instance = createInstance('ojs-view', {});

            hideInstance(instance);

            const DisplayStyle = (globalThis as any).CS.UnityEngine.UIElements.DisplayStyle;
            expect(instance.element.style.display).toBe(DisplayStyle.None);
        });

        it('unhideInstance clears the inline display, so USS decides again', () => {
            const instance = createInstance('ojs-view', {});
            const DisplayStyle = (globalThis as any).CS.UnityEngine.UIElements.DisplayStyle;
            instance.element.style.display = DisplayStyle.None;

            unhideInstance(instance, {});

            expect(instance.element.style.display).toBeUndefined();
        });

        it('unhideInstance restores the element\'s own display: none', () => {
            const props = { style: { display: 'none' } } as BaseProps;
            const instance = createInstance('ojs-view', props);
            const DisplayStyle = (globalThis as any).CS.UnityEngine.UIElements.DisplayStyle;

            hideInstance(instance);
            unhideInstance(instance, props);

            expect(instance.element.style.display).toBe(DisplayStyle.None);
        });

        // A Suspense boundary that suspends again hides the texts it showed. A
        // merged text shows only through its parent's text, so that is what hides it
        it('a merged text Suspense hides leaves its parent\'s text, and is back once shown', () => {
            const parent = createInstance('ojs-text', {});
            const [count, label, fallback] = ['count ', 'L1', 'wait'].map(t => createTextInstance(t));
            appendInitialChild(parent, count);
            appendInitialChild(parent, label);

            hideTextInstance(label);
            appendChild(parent, fallback);
            expect(getMockElement(parent).text).toBe('count wait');

            removeChild(parent, fallback);
            unhideTextInstance(label, 'L1');
            expect(getMockElement(parent).text).toBe('count L1');
        });

        it('a hidden merged text stays hidden when its parent unmerges', () => {
            const parent = createInstance('ojs-text', {});
            const [count, label] = ['count ', 'L1'].map(t => createTextInstance(t));
            appendInitialChild(parent, count);
            appendInitialChild(parent, label);
            hideTextInstance(label);

            appendChild(parent, createInstance('ojs-view', {}));

            const DisplayStyle = (globalThis as any).CS.UnityEngine.UIElements.DisplayStyle;
            expect(label.element.style.display).toBe(DisplayStyle.None);
            expect(count.element.style.display).not.toBe(DisplayStyle.None);

            unhideTextInstance(label, 'L1');
            expect(label.element.style.display).toBe(DisplayStyle.Flex);
        });
    });

    describe('prepareUpdate', () => {
        it('returns true when props differ', () => {
            const instance = createInstance('ojs-view', { style: { width: 100 } });

            const result = prepareUpdate(
                instance,
                'ojs-view',
                { style: { width: 100 } } as BaseProps,
                { style: { width: 200 } } as BaseProps,
                null as any,
                null as any
            );

            expect(result).toBe(true);
        });

        it('returns null when props are same reference', () => {
            const props = { style: { width: 100 } };
            const instance = createInstance('ojs-view', props);

            const result = prepareUpdate(
                instance,
                'ojs-view',
                props as BaseProps,
                props as BaseProps,
                null as any,
                null as any
            );

            expect(result).toBeNull();
        });
    });
});

describe("onGenerateVisualContent", () => {
    const draw = () => { /* a drawing */ };
    const other = () => { /* a different drawing */ };

    /** Builds an instance the way the reconciler does, with the given props. */
    function make(props: BaseProps) {
        return hostConfig.createInstance(
            "ojs-view", props as never, null as never, null as never, null as never,
        ) as Instance;
    }

    it("assigns the callback to the element", () => {
        const instance = make({ onGenerateVisualContent: draw });
        expect((instance.element as unknown as { generateVisualContent: unknown }).generateVisualContent)
            .toBe(draw);
    });

    /**
     * The bug this exists for. A card showed one suit's rank beside another
     * suit's pip, because the pip was drawn by a callback that had been
     * replaced and the element was never told to paint again.
     */
    it("asks for a repaint when the callback changes", () => {
        const instance = make({ onGenerateVisualContent: draw });
        const element = instance.element as unknown as { repaints: number };
        const before = element.repaints;

        commitUpdate(
            instance, "ojs-view",
            { onGenerateVisualContent: draw } as TestProps,
            { onGenerateVisualContent: other } as TestProps,
        );

        expect(element.repaints).toBeGreaterThan(before);
    });

    it("asks for a repaint when the callback is removed", () => {
        const instance = make({ onGenerateVisualContent: draw });
        const element = instance.element as unknown as { repaints: number };
        const before = element.repaints;

        commitUpdate(
            instance, "ojs-view",
            { onGenerateVisualContent: draw } as TestProps,
            {} as TestProps,
        );

        expect(element.repaints).toBeGreaterThan(before);
    });

    /** An unchanged callback must not repaint, or every frame redraws. */
    it("does not repaint when the callback is the same", () => {
        const instance = make({ onGenerateVisualContent: draw });
        const element = instance.element as unknown as { repaints: number };
        const before = element.repaints;

        commitUpdate(
            instance, "ojs-view",
            { onGenerateVisualContent: draw } as TestProps,
            { onGenerateVisualContent: draw } as TestProps,
        );

        expect(element.repaints).toBe(before);
    });
});

/**
 * The wheel step is half of a pair. The other half, the notch, lives in the
 * WebGL bootstrap, and the two have to move together: distance per gesture is
 * (gesture / notch) x 3 x step, so a step that does not follow the notch is a
 * sensitivity change dressed up as a smoothness one.
 */
describe('ScrollView wheel step, paired with the WebGL notch', () => {
    const globals = globalThis as unknown as { __ojWheelNotch?: unknown };
    afterEach(() => { delete globals.__ojWheelNotch; });

    it('leaves the step alone when nothing is normalising the wheel', () => {
        // Off WebGL there is no notch, nothing is compensating, and lowering
        // this would only make scrolling slower.
        const instance = createInstance('ojs-scrollview', {});
        expect((getMockElement(instance) as any).mouseWheelScrollSize).toBeUndefined();
    });

    it('derives the step from the notch', () => {
        globals.__ojWheelNotch = 100;
        expect((getMockElement(createInstance('ojs-scrollview', {})) as any).mouseWheelScrollSize).toBeCloseTo(18);
        globals.__ojWheelNotch = 33;
        expect((getMockElement(createInstance('ojs-scrollview', {})) as any).mouseWheelScrollSize).toBeCloseTo(5.94);
    });

    it('keeps distance per gesture constant as the notch changes', () => {
        // The whole point, stated as the arithmetic rather than as a comment:
        // a 300px gesture covers the same ground whatever the granularity.
        const distance = (notch: number) => {
            globals.__ojWheelNotch = notch;
            const step = (getMockElement(createInstance('ojs-scrollview', {})) as any).mouseWheelScrollSize as number;
            return Math.floor(300 / notch) * 3 * step;
        };
        // Within a couple of percent, not to the pixel: a gesture is a whole
        // number of notches and 300 does not divide evenly by both, so the
        // remainder differs. 160.4 against 162 here.
        const [fine, coarse] = [distance(33), distance(100)];
        expect(Math.abs(fine - coarse) / coarse).toBeLessThan(0.02);
    });

    it('lets an explicit prop win', () => {
        globals.__ojWheelNotch = 33;
        const instance = createInstance('ojs-scrollview', { mouseWheelScrollSize: 40 } as TestProps);
        expect((getMockElement(instance) as any).mouseWheelScrollSize).toBe(40);
    });

    it('ignores a notch that is not a usable number', () => {
        for (const bad of [0, -5, '33', null, undefined, NaN]) {
            globals.__ojWheelNotch = bad;
            expect((getMockElement(createInstance('ojs-scrollview', {})) as any).mouseWheelScrollSize).toBeUndefined();
        }
    });
});

describe('ShaderProgram uniforms', () => {
    /** What compile() gives. */
    const program = (uniforms: string[], hash = 'abc') => ({ hash, uniforms });
    /** What a bundle built before onejs-unity 0.6 carries: the removed VM's buffer. */
    const encoded = (uniforms: string[], hash = 'abc') => ({
        ...program(uniforms, hash), data: [1, 0, 0, 0, 0, 0, 0, 0], instructions: 1, resultRegister: 0, wire: 2,
    });

    it('sends a compiled program across with an empty buffer', () => {
        const instance = createInstance('ojs-shaderfx', { program: program(['warp'], 'c') } as any, null as any, null, null);
        const [data, instructions, result, hash, names] = (instance.element as any).SetProgram.mock.calls[0];
        expect(data).toBeInstanceOf(Float32Array);
        expect(data.length).toBe(0);
        expect([instructions, result, hash, names]).toEqual([0, 0, 'c', ['warp']]);
    });

    it('ignores the buffer an older bundle carries, and sends the program as a compiled one', () => {
        const instance = createInstance('ojs-shaderfx', { program: encoded(['warp'], 'e') } as any, null as any, null, null);
        const call = (instance.element as any).SetProgram.mock.calls[0];
        expect(call).toHaveLength(5);
        const [data, instructions, result, hash, names] = call;
        expect(data.length).toBe(0);
        expect([instructions, result, hash, names]).toEqual([0, 0, 'e', ['warp']]);
    });

    /**
     * onejs-unity 0.6 on OneJS 3.6: the npm side updated past the Unity side.
     * That OneJS throws on an empty buffer, so the program never goes across,
     * and the one line says which package to move rather than leaving an empty
     * element and a message about the VM's instruction count.
     */
    it('says a compiled program needs a newer OneJS, once, rather than handing it to one that throws', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            for (const flag of [undefined, false]) {
                MockShaderEffectElement.accepts = flag;
                const hash = `old-${flag}`;
                const p = { ...program(['warp'], hash), defaults: [1, 0, 0, 1] };
                const instance = createInstance('ojs-shaderfx', { program: p } as any, null as any, null, null);
                const el = instance.element as any;
                // A second element on the same program says nothing more.
                createInstance('ojs-shaderfx', { program: p } as any, null as any, null, null);
                expect(el.SetProgram).not.toHaveBeenCalled();
                expect(el.SetUniform).not.toHaveBeenCalled();
                const lines = error.mock.calls.filter((c) => String(c[0]).includes(hash));
                expect(lines).toHaveLength(1);
                expect(String(lines[0]![0])).toContain('needs OneJS 3.7 or newer');
            }
            // A program carrying a buffer is no exception: onejs-react 0.2 needs OneJS 3.7.
            const old = createInstance('ojs-shaderfx', { program: encoded([], 'buffered') } as any, null as any, null, null);
            expect((old.element as any).SetProgram).not.toHaveBeenCalled();
            expect(error.mock.calls.filter((c) => String(c[0]).includes('buffered'))).toHaveLength(1);
        } finally {
            MockShaderEffectElement.accepts = true;
            error.mockRestore();
        }
    });

    /**
     * A program that reads the previous frame, frame or deltaTime needs an
     * element that steps it. One that cannot would draw a clear previous frame
     * and frame 0 forever, so it is not handed the program, and says so once.
     */
    describe('a program that reads what came before', () => {
        const none = { previous: false, frame: false, deltaTime: false };
        const trail = (hash: string) => ({ ...program([], hash), reads: { previous: true, frame: false, deltaTime: true } });

        it('goes to an element that steps programs', () => {
            const el = createInstance('ojs-shaderfx', { program: trail('t1') } as any, null as any, null, null).element as any;
            expect(el.SetProgram).toHaveBeenCalledTimes(1);
        });

        it('says it needs a newer OneJS, once, rather than drawing its first frame forever', () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => {});
            try {
                for (const flag of [undefined, false]) {
                    MockShaderEffectElement.steps = flag;
                    const hash = `nostep-${flag}`;
                    const el = createInstance('ojs-shaderfx', { program: trail(hash) } as any, null as any, null, null).element as any;
                    createInstance('ojs-shaderfx', { program: trail(hash) } as any, null as any, null, null);
                    expect(el.SetProgram).not.toHaveBeenCalled();
                    const lines = error.mock.calls.filter((c) => String(c[0]).includes(hash));
                    expect(lines).toHaveLength(1);
                    expect(String(lines[0]![0])).toContain('reads the previous frame, frame or deltaTime');
                    // A plain program on the same OneJS draws as it always did,
                    // and so does one built before reads existed.
                    for (const p of [{ ...program([], `plain-${flag}`), reads: none }, program([], `old-${flag}`)]) {
                        const plain = createInstance('ojs-shaderfx', { program: p } as any, null as any, null, null).element as any;
                        expect(plain.SetProgram).toHaveBeenCalledTimes(1);
                    }
                }
            } finally {
                MockShaderEffectElement.steps = true;
                error.mockRestore();
            }
        });
    });

    /**
     * `pixelated` shows a picture smaller than its element as hard-edged
     * pixels, as CSS's image-rendering: pixelated does. Off, the element
     * smooths it, as it always has.
     */
    describe('pixelated', () => {
        it('turns hard pixels on and off with the prop, and leaves a new element smooth', () => {
            const smooth = createInstance('ojs-shaderfx', { program: program([], 'px1') } as any, null as any, null, null);
            expect((smooth.element as any).Pixelated).toBe(false);

            const props = { program: program([], 'px2'), resolution: [4, 4], pixelated: true } as any;
            const instance = createInstance('ojs-shaderfx', props, null as any, null, null);
            const el = instance.element as any;
            expect(el.Pixelated).toBe(true);
            commitUpdate(instance, 'ojs-shaderfx', props, { ...props, pixelated: false });
            expect(el.Pixelated).toBe(false);
            commitUpdate(instance, 'ojs-shaderfx', { ...props, pixelated: false }, { ...props, pixelated: true });
            expect(el.Pixelated).toBe(true);
            // Removing the prop is turning it off.
            const { pixelated: _, ...without } = props;
            commitUpdate(instance, 'ojs-shaderfx', props, without);
            expect(el.Pixelated).toBe(false);
        });

        it('works on a shader as well as a program', () => {
            const el = createInstance('ojs-shaderfx', { shader: 'OneJS/Fire', pixelated: true } as any, null as any, null, null).element as any;
            expect(el.Pixelated).toBe(true);
        });

        it('says once that a OneJS before 3.9.11 smooths the picture anyway', () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => {});
            try {
                MockShaderEffectElement.pixelates = false;
                const a = createInstance('ojs-shaderfx', { program: program([], 'px3'), pixelated: true } as any, null as any, null, null);
                createInstance('ojs-shaderfx', { program: program([], 'px4'), pixelated: true } as any, null as any, null, null);
                expect((a.element as any).Pixelated).toBeUndefined();
                const lines = error.mock.calls.filter((c) => String(c[0]).includes('pixelated'));
                expect(lines).toHaveLength(1);
                expect(String(lines[0]![0])).toContain('OneJS 3.9.11');
                // Nothing to say when nobody asked for it.
                error.mockClear();
                createInstance('ojs-shaderfx', { program: program([], 'px5') } as any, null as any, null, null);
                expect(error).not.toHaveBeenCalled();
            } finally {
                MockShaderEffectElement.pixelates = true;
                error.mockRestore();
            }
        });
    });

    /**
     * `pixelRatio` draws that many pixels per layout point, for a panel scaled
     * by the screen's density. A new ratio is a new size, which clears a
     * program's previous frame, so it is sent only when it changes.
     */
    describe('pixelRatio', () => {
        it('sends the ratio when it changes, and 1 when the prop goes', () => {
            const props = { program: program([], 'pr1'), pixelRatio: 3 } as any;
            const instance = createInstance('ojs-shaderfx', props, null as any, null, null);
            const el = instance.element as any;
            expect(el.PixelRatio).toBe(3);
            commitUpdate(instance, 'ojs-shaderfx', props, { ...props });
            commitUpdate(instance, 'ojs-shaderfx', { ...props }, { ...props, uniforms: {} });
            expect(el.pixelRatioWrites).toEqual([3]);
            commitUpdate(instance, 'ojs-shaderfx', props, { ...props, pixelRatio: 2 });
            const { pixelRatio: _, ...without } = props;
            commitUpdate(instance, 'ojs-shaderfx', { ...props, pixelRatio: 2 }, without);
            expect(el.pixelRatioWrites).toEqual([3, 2, 1]);
            expect(el.PixelRatio).toBe(1);
        });

        it('sends nothing for an element that never asks, or asks for 1', () => {
            const a = createInstance('ojs-shaderfx', { program: program([], 'pr2') } as any, null as any, null, null).element as any;
            const b = createInstance('ojs-shaderfx', { program: program([], 'pr3'), pixelRatio: 1 } as any, null as any, null, null).element as any;
            expect(a.pixelRatioWrites).toEqual([]);
            expect(b.pixelRatioWrites).toEqual([]);
        });

        it('takes a value that is not a positive number as 1', () => {
            const el = createInstance('ojs-shaderfx', { program: program([], 'pr4'), pixelRatio: -2 } as any, null as any, null, null).element as any;
            expect(el.pixelRatioWrites).toEqual([]);
        });

        it('says once that a OneJS before 3.9.19 draws in points anyway', () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => {});
            try {
                MockShaderEffectElement.hasPixelRatio = false;
                createInstance('ojs-shaderfx', { program: program([], 'pr5'), pixelRatio: 3 } as any, null as any, null, null);
                createInstance('ojs-shaderfx', { program: program([], 'pr6'), pixelRatio: 2 } as any, null as any, null, null);
                const lines = error.mock.calls.filter((c) => String(c[0]).includes('pixelRatio'));
                expect(lines).toHaveLength(1);
                expect(String(lines[0]![0])).toContain('OneJS 3.9.19');
            } finally {
                MockShaderEffectElement.hasPixelRatio = true;
                error.mockRestore();
            }
        });
    });

    it('sets a declared uniform by its slot', () => {
        const instance = createInstance('ojs-shaderfx',
            { program: program(['warp', 'hue']), uniforms: { hue: 0.25 } } as any,
            null as any, null, null);
        const el = instance.element as any;
        expect(el.SetUniform).toHaveBeenCalledWith(1, 0.25, 0, 0, 0);
        expect(console.warn).not.toHaveBeenCalled();
    });

    it('hands the HLSL to a host that asks for it, and never emits it otherwise', () => {
        const emitted = vi.fn(() => 'Shader "x"');
        const withSource = (hash: string) => {
            const p = program(['k'], hash);
            Object.defineProperty(p, 'hlsl', { enumerable: false, get: emitted });
            return p;
        };
        // Play: the host has nothing to compile with, and the getter is not touched.
        const quiet = createInstance('ojs-shaderfx', { program: withSource('play') } as any, null as any, null, null);
        expect((quiet.element as any).RecordProgram).not.toHaveBeenCalled();
        expect(emitted).not.toHaveBeenCalled();
        // An editor with no generated shader for this hash asks for the source.
        const instance = createInstance('ojs-shaderfx', { program: withSource('editor') } as any, null as any, null, null);
        const el = instance.element as any;
        el.SetProgram.mockReturnValue(true);
        commitUpdate(instance, 'ojs-shaderfx', { program: withSource('editor') } as any,
            { program: withSource('editor-2') } as any, null as any);
        expect(el.RecordProgram).toHaveBeenCalledWith('editor-2', 'Shader "x"');
        expect(emitted).toHaveBeenCalledTimes(1);
    });

    it('hands WGSL and GLSL only to a player that can compile them', () => {
        const wgsl = vi.fn(() => '@fragment fn sl_fs() {}');
        const withWeb = (hash: string) => {
            const p = program(['k'], hash);
            Object.defineProperty(p, 'wgsl', { enumerable: false, get: wgsl });
            Object.defineProperty(p, 'glsl', { enumerable: false, get: () => '#version 300 es' });
            return p;
        };
        // No web compiler (the editor, a native player): the getters are not touched.
        const quiet = createInstance('ojs-shaderfx', { program: withWeb('native') } as any, null as any, null, null);
        expect((quiet.element as any).SetProgramWeb).not.toHaveBeenCalled();
        expect(wgsl).not.toHaveBeenCalled();
        // A WebGL player that can.
        const instance = createInstance('ojs-shaderfx', { program: withWeb('web') } as any, null as any, null, null);
        const el = instance.element as any;
        el.WantsWebSource = true;
        commitUpdate(instance, 'ojs-shaderfx', { program: withWeb('web') } as any,
            { program: withWeb('web-2') } as any, null as any);
        expect(el.SetProgramWeb).toHaveBeenCalledWith('@fragment fn sl_fs() {}', '#version 300 es');
    });

    it('never calls SetCompiled, whatever a program or its props say', () => {
        const instance = createInstance('ojs-shaderfx', { program: encoded([], 'c1'), compiled: false } as any, null as any, null, null);
        expect((instance.element as any).SetCompiled).not.toHaveBeenCalled();
    });

    it('seeds the declared defaults before anything the caller passes', () => {
        // The generated shader starts at its Properties block; the VM's uniform
        // array starts at zero. Seeding here is what stops the same program
        // rendering one way in the browser and another after an eject.
        const p = { ...program(['warp', 'hue'], 'seeded'), defaults: [0.5, 0, 0, 1, 0.25, 0, 0, 1] };
        const instance = createInstance('ojs-shaderfx',
            { program: p, uniforms: { hue: 0.9 } } as any, null as any, null, null);
        const el = instance.element as any;
        expect(el.SetUniform.mock.calls).toEqual([
            [0, 0.5, 0, 0, 1],
            [1, 0.25, 0, 0, 1],
            // The caller's own value lands last, so it wins.
            [1, 0.9, 0, 0, 0],
        ]);
    });

    it('sends nothing when an inline array uniform rerenders with the same values', () => {
        // `uniforms={{ tint: [1, 0.5, 0, 1] }}` makes a new array every render.
        // Compared by identity, every render re-sent every uniform.
        const p = program(['tint', 'warp'], 'inline-array');
        const instance = createInstance('ojs-shaderfx',
            { program: p, uniforms: { tint: [1, 0.5, 0, 1], warp: 2 } } as any, null as any, null, null);
        const el = instance.element as any;
        el.SetUniform.mockClear();
        commitUpdate(instance, 'ojs-shaderfx', { program: p, uniforms: { tint: [1, 0.5, 0, 1], warp: 2 } } as any,
            { program: p, uniforms: { tint: [1, 0.5, 0, 1], warp: 2 } } as any, null as any);
        expect(el.SetUniform).not.toHaveBeenCalled();
        commitUpdate(instance, 'ojs-shaderfx', { program: p, uniforms: { tint: [1, 0.5, 0, 1], warp: 2 } } as any,
            { program: p, uniforms: { tint: [1, 0.6, 0, 1], warp: 2 } } as any, null as any);
        expect(el.SetUniform).toHaveBeenCalledWith(0, 1, 0.6, 0, 1);
    });

    it('gives a new program the uniforms and textures the caller set, though they did not change', () => {
        // A new program is a new material: the values set on the old one went
        // with it. A cart whose uniforms object stays the same across the
        // change (a live .sl swap in the Play editor, the Ghost Hunt dry run of
        // 1 Oct 2026, or a cart picking between two programs) kept them only
        // in its props, and the new program drew its defaults instead.
        const uniforms = { hue: 0.9 };
        const grain = {};
        const textures = { grain };
        const first = { ...program(['warp', 'hue'], 'swap-1'), defaults: [0.5, 0, 0, 1, 0.25, 0, 0, 1], textures: ['grain'] };
        const second = { ...program(['warp', 'hue'], 'swap-2'), defaults: [0.7, 0, 0, 1, 0.3, 0, 0, 1], textures: ['grain'] };
        const instance = createInstance('ojs-shaderfx', { program: first, uniforms, textures } as any, null as any, null, null);
        const el = instance.element as any;
        el.SetUniform.mockClear();
        el.SetProgramTexture.mockClear();
        commitUpdate(instance, 'ojs-shaderfx', { program: first, uniforms, textures } as any,
            { program: second, uniforms, textures } as any, null as any);
        expect(el.SetUniform.mock.calls).toEqual([
            [0, 0.7, 0, 0, 1],
            [1, 0.3, 0, 0, 1],
            [1, 0.9, 0, 0, 0],
        ]);
        expect(el.SetProgramTexture).toHaveBeenCalledWith(0, grain);
        // And the same program again sends nothing.
        el.SetUniform.mockClear();
        commitUpdate(instance, 'ojs-shaderfx', { program: second, uniforms, textures } as any,
            { program: second, uniforms, textures } as any, null as any);
        expect(el.SetUniform).not.toHaveBeenCalled();
    });

    it('starts a program encoded before defaults existed at zero, as it always did', () => {
        const instance = createInstance('ojs-shaderfx',
            { program: program(['warp'], 'older') } as any, null as any, null, null);
        expect((instance.element as any).SetUniform).not.toHaveBeenCalled();
    });

    it('binds a texture by the slot the program gave it, not by its name', () => {
        // Both backends declare _Tex0, _Tex1 and on, so a material property named
        // "grain" reached neither and the picture came out of an unbound
        // sampler, quietly, in the browser and after an eject alike.
        const p = { ...program(['warp'], 'tex'), textures: ['grain', 'mask'] };
        const tex = {};
        const instance = createInstance('ojs-shaderfx',
            { program: p, textures: { mask: tex, grain: 'noise' } } as any, null as any, null, null);
        const el = instance.element as any;
        expect(el.SetProgramTexture).toHaveBeenCalledWith(1, tex);
        expect(el.SetProgramBuiltinTexture).toHaveBeenCalledWith(0, 'noise');
        // The by-name path belongs to ShaderEffect, which has real property names.
        expect(el.SetTexture).not.toHaveBeenCalled();
    });

    it('sends a ramp as a Float32Array, so whole-number colours still bind to float[]', () => {
        const instance = createInstance('ojs-shaderfx',
            { ramp: ['#ff0000', '#0000ff'] } as any, null as any, null, null);
        const el = instance.element as any;
        expect(el.SetRamp).toHaveBeenCalledTimes(1);
        const [name, rgba] = el.SetRamp.mock.calls[0];
        expect(name).toBe('_Ramp');
        expect(rgba).toBeInstanceOf(Float32Array);
        expect(Array.from(rgba)).toEqual([1, 0, 0, 1, 0, 0, 1, 1]);
    });

    it('warns once about a texture name the program never declared', () => {
        const p = { ...program([], 'tex-typo'), textures: ['grain'] };
        const instance = createInstance('ojs-shaderfx',
            { program: p, textures: { grian: {} } } as any, null as any, null, null);
        expect((instance.element as any).SetProgramTexture).not.toHaveBeenCalled();
        expect(console.warn).toHaveBeenCalledTimes(1);
        expect(String((console.warn as any).mock.calls[0][0])).toContain('"grain"');
    });

    it('warns once about a name the program never declared, and names the ones it did', () => {
        const instance = createInstance('ojs-shaderfx',
            { program: program(['warp', 'hue'], 'typo-once'), uniforms: { wrap: 1 } } as any,
            null as any, null, null);
        const el = instance.element as any;
        expect(el.SetUniform).not.toHaveBeenCalled();
        expect(console.warn).toHaveBeenCalledTimes(1);
        const message = String((console.warn as any).mock.calls[0][0]);
        expect(message).toContain('"wrap"');
        expect(message).toContain('"warp", "hue"');

        // The same typo on the next render is the same bug, not a new one.
        commitUpdate(instance, 'ojs-shaderfx',
            { program: program(['warp', 'hue'], 'typo-once'), uniforms: { wrap: 1 } } as any,
            { program: program(['warp', 'hue'], 'typo-once'), uniforms: { wrap: 2 } } as any,
            null as any);
        expect(console.warn).toHaveBeenCalledTimes(1);
    });
});

describe('Slider range words', () => {
    it('accepts min and max, and applies them before value', () => {
        const instance = createInstance('ojs-slider', { min: 10, max: 50, value: 30 } as any, null as any, null, null);
        const el = instance.element as any;
        expect(el.lowValue).toBe(10);
        expect(el.highValue).toBe(50);
        expect(el.value).toBe(30);
    });

    it('still accepts lowValue and highValue, and lets the word win when both are given', () => {
        const instance = createInstance('ojs-slider', { lowValue: 1, highValue: 9, min: 2 } as any, null as any, null, null);
        const el = instance.element as any;
        expect(el.lowValue).toBe(2);
        expect(el.highValue).toBe(9);
    });
});
