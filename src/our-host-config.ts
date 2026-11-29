import type { HostConfig } from 'react-reconciler';
import type { Container, Instance, TextInstance, ChildSet } from 'onejs-elements/host-config';
import type { BaseProps, VisualElement } from './types';

// The element operations typed as the reconciler's host config, for renderer.ts and the tests that call them.
// A file of its own so that it is not API: renderer.ts only uses it, so its declarations do not name it, and the
// index never exports it.
// NOTE: We use a type assertion because @types/react-reconciler (0.28.x) is outdated
// and doesn't match react-reconciler 0.31.x (React 19). The HostConfig interface
// has changed significantly: notably commitUpdate no longer receives updatePayload.
// Once @types/react-reconciler is updated for React 19, we can use proper typing.
export type OurHostConfig = HostConfig<
    string,           // Type
    BaseProps,        // Props
    Container,        // Container
    Instance,         // Instance
    TextInstance,     // TextInstance
    never,            // SuspenseInstance
    never,            // HydratableInstance
    VisualElement & { pickingMode?: number }, // PublicInstance - refs point to the actual UI Toolkit element
    {},               // HostContext
    true,             // UpdatePayload (true = needs update)
    ChildSet,         // ChildSet
    number,           // TimeoutHandle
    number            // NoTimeout
>;
