/// <reference types="unity-types" />
//
// The CS.* aliases below are part of this package's public type surface, and CS
// is an ambient global from unity-types rather than an import. A consumer who
// does not list unity-types in their tsconfig "types" array would otherwise
// compile these sources and get TS2503 for a namespace they never asked about.
// Declaring the dependency here means the package carries its own requirement.

import type { ReactNode } from 'react';
import type { ColorInput } from 'onejs-elements/color';
import type {
  ViewStyle,
  ChangeEventHandler,
  ElementProps,
  VisualElement,
  TreeViewItem,
} from 'onejs-elements/types';

// The element types live in onejs-elements, shared with every OneJS renderer.
export type {
  StyleLength,
  StyleColor,
  Texture,
  Font,
  ViewStyle,
  OneJSEvent,
  PointerEventData,
  MouseEventData,
  WheelEventData,
  KeyEventData,
  ChangeEventData,
  FocusEventData,
  GeometryEventData,
  NavigationDirection,
  NavigationEventData,
  InputEventData,
  TransitionEventData,
  PointerEventHandler,
  MouseEventHandler,
  WheelEventHandler,
  KeyEventHandler,
  ChangeEventHandler,
  FocusEventHandler,
  GeometryEventHandler,
  NavigationEventHandler,
  InputEventHandler,
  TransitionEventHandler,
  Vector2,
  Color,
  Angle,
  ArcDirection,
  Painter2D,
  MeshGenerationContext,
  GenerateVisualContentCallback,
  RenderContainer,
  VisualElement,
  TextElement,
  LabelElement,
  ButtonElement,
  TextFieldElement,
  ToggleElement,
  SliderElement,
  ScrollViewElement,
  ImageElement,
  FrostedGlassElement,
  TreeViewItem,
} from 'onejs-elements/types';



// Base props for all components: an element's props, plus React's key and children
export interface BaseProps extends ElementProps {
  key?: string | number;
  children?: ReactNode;
}

// Component-specific props
export interface ViewProps extends BaseProps {
  /**
   * Presses on this View are the game's, not the UI's: a full-screen drag or
   * tap area keeps its handlers, but ojplay's `overUI` (and so `useStick`)
   * looks past it, so a stick beside it still moves. A button inside it is
   * still UI. Adds the class `oj-world` (`PASS_THROUGH_CLASS`).
   */
  passThrough?: boolean;
}

export interface TextProps extends BaseProps {
  text?: string;
}

export interface LabelProps extends BaseProps {
  text?: string;
}

export interface ButtonProps extends BaseProps {
  text?: string;
}

export interface TextFieldProps extends BaseProps {
  /**
   * Controlled text. The field always shows this: a change `onChange` rejects
   * or rewrites is put back. Leave it out for an uncontrolled field.
   */
  value?: string;
  label?: string;
  placeholder?: string;
  multiline?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  isPasswordField?: boolean;
  maskChar?: string;
  isDelayed?: boolean;
  selectAllOnFocus?: boolean;
  selectAllOnMouseUp?: boolean;
  hideMobileInput?: boolean;
  autoCorrection?: boolean;
  onChange?: ChangeEventHandler<string>;
  /**
   * Classes for the inner input element, where the visible box (border,
   * background, padding) actually lives. `className` lands on the outer
   * field and cannot reach it.
   */
  inputClassName?: string;
  /** Inline styles for the inner input element. See `inputClassName`. */
  inputStyle?: ViewStyle;
}

export interface ToggleProps extends BaseProps {
  /**
   * Controlled state. The toggle always shows this: a click `onChange` does
   * not accept is undone. Leave it out for an uncontrolled toggle.
   */
  value?: boolean;
  label?: string;
  text?: string;
  toggleOnLabelClick?: boolean;
  onChange?: ChangeEventHandler<boolean>;
}

export interface SliderProps extends BaseProps {
  /**
   * Controlled position. The slider always shows this: a drag `onChange`
   * clamps or rejects is put back. Leave it out for an uncontrolled slider.
   */
  value?: number;
  label?: string;
  /** Smallest value. `lowValue` is UI Toolkit's name for the same thing and still works. */
  min?: number;
  /** Largest value. `highValue` is UI Toolkit's name for the same thing and still works. */
  max?: number;
  lowValue?: number;
  highValue?: number;
  direction?: 'Horizontal' | 'Vertical';
  pageSize?: number;
  showInputField?: boolean;
  inverted?: boolean;
  fill?: boolean;
  onChange?: ChangeEventHandler<number>;
}

export interface ScrollViewProps extends BaseProps {
  // Scroll direction
  mode?: 'Vertical' | 'Horizontal' | 'VerticalAndHorizontal';

  // Scrollbar visibility
  horizontalScrollerVisibility?: 'Auto' | 'AlwaysVisible' | 'Hidden';
  verticalScrollerVisibility?: 'Auto' | 'AlwaysVisible' | 'Hidden';

  // Scroll behavior
  elasticity?: number;
  elasticAnimationIntervalMs?: number;
  scrollDecelerationRate?: number;
  mouseWheelScrollSize?: number;
  horizontalPageSize?: number;
  verticalPageSize?: number;

  // Touch behavior
  touchScrollBehavior?: 'Unrestricted' | 'Elastic' | 'Clamped';

  // Nested scroll handling
  nestedInteractionKind?: 'Default' | 'StopScrolling' | 'ForwardScrolling';
}

export interface ImageProps extends BaseProps {
  /** Path to image asset relative to the assets/ folder. Supports PNG, JPG, and SVG files. */
  src?: string;
  /** Pre-loaded Texture2D or VectorImage object. Type is auto-detected at runtime. */
  image?: object;
  /** Sprite to display (alternative to image) */
  sprite?: object;
  /** How the image scales to fit the element */
  scaleMode?: 'StretchToFill' | 'ScaleAndCrop' | 'ScaleToFit';
  /** Tint color applied to the image */
  tintColor?: string;
  /** Region of the texture to show, in texture pixels from the top left. Not for sprites. */
  sourceRect?: { x: number; y: number; width: number; height: number };
  /** UV coordinates for the image */
  uv?: { x: number; y: number; width: number; height: number };
}


// ListView uses Unity's virtualization callbacks directly
// This is intentionally imperative: ListView manages its own element recycling
export interface FrostedGlassProps extends BaseProps {
  /** Blur radius in screen pixels. Higher = more blurry. Default: 10. */
  blur?: number;
  /** Tint overlaid on the blurred background: any colour OneJS takes. */
  tint?: ColorInput;
}

/** Internal props for the ojs-frostedglass intrinsic element */
export interface FrostedGlassIntrinsicProps extends BaseProps {
  blurRadius?: number;
  tintColor?: any;
}


export interface ListViewCommonProps extends BaseProps {
  // Data source: the array of items to display
  itemsSource: unknown[];

  // Virtualization settings
  fixedItemHeight?: number;
  virtualizationMethod?: 'FixedHeight' | 'DynamicHeight';

  // Selection
  selectionType?: 'None' | 'Single' | 'Multiple';
  selectedIndex?: number;
  selectedIndices?: number[];
  onSelectionChange?: (selectedIndices: number[]) => void;
  onItemsChosen?: (chosenItems: unknown[]) => void;

  // Reordering
  reorderable?: boolean;
  reorderMode?: 'Simple' | 'Animated';

  // Header/Footer
  showFoldoutHeader?: boolean;
  headerTitle?: string;
  showAddRemoveFooter?: boolean;

  // Appearance
  showBorder?: boolean;
  showAlternatingRowBackgrounds?: 'None' | 'ContentOnly' | 'All';
}

/**
 * Imperative rows: you create the row element and fill it yourself.
 *
 * The element is pooled and recycled, so `bindItem` must set every property it
 * cares about rather than assuming a fresh element.
 */
export interface ListViewImperativeProps extends ListViewCommonProps {
  // Element creation callback: called when ListView needs a new visual element
  // Return a VisualElement (e.g., new CS.UnityEngine.UIElements.Label())
  makeItem: () => VisualElement;

  // Bind callback: called to populate an element with data at the given index
  // The element is recycled, so clear/set all relevant properties
  bindItem: (element: VisualElement, index: number) => void;

  // Optional: called when an element is about to be recycled
  unbindItem?: (element: VisualElement, index: number) => void;

  // Optional: called when an element is being destroyed
  destroyItem?: (element: VisualElement) => void;

  renderItem?: never;
}

/**
 * JSX rows: React renders each visible row, the ListView keeps virtualizing.
 *
 * Only the rows on screen are rendered, exactly as with makeItem/bindItem.
 * Scrolling renders the rows it brings in and leaves the others alone. A row
 * element that is recycled gets its contents rebuilt, so state inside a row
 * never reaches another item. Hooks, context and event props all work inside a
 * row.
 *
 * @example
 * <ListView
 *     itemsSource={items}
 *     fixedItemHeight={38}
 *     renderItem={(item: Item, index) => (
 *         <View style={{ flexDirection: "row", alignItems: "center", flexGrow: 1 }}>
 *             <Label text={item.name} style={{ flexGrow: 1 }} />
 *             <Button text="Buy" onClick={() => buy(index)} />
 *         </View>
 *     )}
 * />
 */
export interface ListViewRenderProps extends ListViewCommonProps {
  // Render callback: returns the JSX for the item at `index`.
  renderItem: (item: any, index: number) => ReactNode;

  /**
   * Says that nothing inside a row holds state of its own, so a recycled row can
   * be patched to its new item instead of rebuilt, which builds no elements.
   *
   * Leave it off if anything in a row does: `useState`, `useRef` or an effect
   * that runs once, a TextField or ScrollView, or a USS transition. What it
   * holds would show up on the next item the row is given.
   */
  statelessRows?: boolean;

  makeItem?: never;
  bindItem?: never;
  unbindItem?: never;
  destroyItem?: never;
}

export type ListViewProps = ListViewImperativeProps | ListViewRenderProps;


export interface TreeViewCommonProps extends BaseProps {
  // Nested data. Reassign a new array/object reference to update the tree.
  rootItems: TreeViewItem[];

  // Virtualization settings
  fixedItemHeight?: number;
  virtualizationMethod?: 'FixedHeight' | 'DynamicHeight';

  // Expand items automatically when data is set
  autoExpand?: boolean;

  // Selection
  selectionType?: 'None' | 'Single' | 'Multiple';
  onSelectionChange?: (items: unknown[], ids: number[]) => void;

  // Appearance
  showBorder?: boolean;
  showAlternatingRowBackgrounds?: 'None' | 'ContentOnly' | 'All';
}

/** Imperative rows: you create the row element and fill it yourself. */
export interface TreeViewImperativeProps extends TreeViewCommonProps {
  // Element creation callback, called when the TreeView needs a new row element.
  // Rows get the expand/collapse toggle and indentation for free; return only
  // the content element (e.g., new CS.UnityEngine.UIElements.Label())
  makeItem: () => VisualElement;

  // Bind callback: populate a recycled row element. `data` is the matching
  // TreeViewItem's data, resolved from the row's id
  bindItem: (element: VisualElement, index: number, data: unknown) => void;

  // Optional: called when a row element is about to be recycled
  unbindItem?: (element: VisualElement, index: number, data: unknown) => void;

  // Optional: called when a row element is being destroyed
  destroyItem?: (element: VisualElement) => void;

  renderItem?: never;
}

/**
 * JSX rows: React renders each visible row, the TreeView keeps virtualizing.
 *
 * The row's expand/collapse toggle and indentation still come from the
 * TreeView, so `renderItem` returns only the row's content.
 *
 * @example
 * <TreeView
 *     rootItems={tree}
 *     fixedItemHeight={24}
 *     renderItem={(data: Node) => <Label text={data.name} />}
 * />
 */
export interface TreeViewRenderProps extends TreeViewCommonProps {
  // Render callback: returns the JSX for the row showing `data`.
  renderItem: (data: any, index: number) => ReactNode;

  makeItem?: never;
  bindItem?: never;
  unbindItem?: never;
  destroyItem?: never;
}

export type TreeViewProps = TreeViewImperativeProps | TreeViewRenderProps;

/**
 * A UI element whose background is generated each frame by a shader. The effect
 * is blitted into a RenderTexture and shown as the element's backgroundImage, so
 * the element stays a normal UI element: border-radius, clipping, opacity and
 * antialiasing all still apply to it.
 *
 * Property names are the shader's own (`_Speed`, `_Ramp`, ...). Effects are a
 * shader plus a thin wrapper component, so adding one needs no C#.
 */
/**
 * A shader language program, compiled once and handed to `<ShaderProgram>`:
 * what `compile()` gives, and what a `.sl` import is.
 *
 * `Names` is the set of uniform names the program declares. A program built by
 * `compile(sl.program(...))` leaves it as `string`, because the EDSL cannot know
 * the names at the type level. A `.sl` file's generated `.d.ts` fills it in, so
 * `uniforms={{ wrap: 1 }}` is a type error at the call site rather than a
 * console warning on a frame nobody is looking at.
 */
export interface CompiledProgram<Names extends string = string> {
  /**
   * Uniform names in slot order.
   *
   * Every backend addresses a uniform by slot, so this is how a name in
   * `uniforms` becomes something it can write. Optional because a program
   * built by an older onejs-unity may not carry it; those set no uniforms
   * rather than setting the wrong ones.
   */
  uniforms?: readonly Names[];
  /**
   * Declared uniform defaults, four floats per slot in slot order.
   *
   * The generated shader writes these into its Properties block, so a compiled
   * material starts at them while the web host's uniform array starts at zero.
   * The host seeds them on upload so every backend begins at the same picture.
   * Optional: a program built by an older onejs-unity carries none, and those
   * start at zero as they always did.
   */
  defaults?: readonly number[];
  /**
   * Texture names in slot order.
   *
   * The same reason the uniform names are here: both backends address a
   * texture by slot, `_Tex0`, `_Tex1` and on, so a host handed the name an author wrote
   * had nothing to set. Optional, and a program built without it binds no
   * textures rather than binding the wrong ones.
   */
  textures?: readonly string[];
  hash: string;
  /**
   * What the program needs kept from one frame to the next: the frame it drew
   * before, the frame count, the step. The element keeps a history only for a
   * program that reads `previous`. Optional: a program built by an older
   * onejs-unity carries none, and reads none of them.
   */
  reads?: { readonly previous: boolean; readonly frame: boolean; readonly deltaTime: boolean };
  /**
   * The program as HLSL, read only when the host asks for it.
   *
   * An editor with no compiled shader for `hash` records this and generates
   * one. `compile()` defines it as a lazy getter, so nothing is emitted unless
   * a host wants it; Play never does.
   */
  readonly hlsl?: string;
  /**
   * The program as WGSL and as GLSL ES 3.00, for a WebGL player to compile and
   * draw. Carried by a `.sl` import (printed at
   * build time); lazy on a `compile()` result, like `hlsl`.
   */
  readonly wgsl?: string;
  readonly glsl?: string;
}

/** @deprecated The name `CompiledProgram` had while programs carried the VM's buffer. */
export type EncodedProgram<Names extends string = string> = CompiledProgram<Names>;

export interface ShaderProgramProps<Names extends string = string> extends Omit<ShaderEffectProps, 'shader' | 'floats' | 'vectors' | 'vectorArrays' | 'colors' | 'ramp' | 'rampProperty'> {
  /**
   * The program to run: a `.sl` import, or `compile(sl.program(...))`.
   *
   * Which backend compiles it is not your concern: the editor and a native
   * player use the shader generated from it, a browser compiles its WGSL or
   * GLSL. The picture is the same either way, which is what makes a Play game
   * eject without changing.
   */
  program: CompiledProgram<Names>;
  /**
   * Uniform values by the name they were declared with: a number, or up to
   * four numbers for a vector (missing components are 0, so a float2 is `[x, y]`).
   */
  uniforms?: Partial<Record<Names, number | readonly number[]>>;
}

export interface ShaderEffectProps extends BaseProps {
  /** Shader to run, resolved through Resources (e.g. "OneJS/Fire"). */
  shader: string;
  /** Render size in px. Omit to follow the element's own layout size. */
  resolution?: [number, number];
  /**
   * Show the picture as hard-edged pixels when it is smaller than the
   * element, as CSS's `image-rendering: pixelated` does: with `resolution`
   * at [32, 32], each pixel is a crisp block. Off by default, which smooths
   * it. Needs OneJS 3.9.11.
   */
  pixelated?: boolean;
  /**
   * Pixels drawn per layout point, 1 by default. A panel scaled by the
   * screen's density shows a picture drawn in points stretched; pass the
   * density (oj's `stage.pixelRatio`) to draw one pixel per screen pixel, at
   * that number squared the cost. A set `resolution` ignores it, and a change
   * clears a program's previous frame, as a resize does. Needs OneJS 3.9.19.
   */
  pixelRatio?: number;
  /** Scalar shader properties. */
  floats?: Record<string, number>;
  /** float4 shader properties. */
  vectors?: Record<string, [number, number, number, number]>;
  /** float4 array properties, as flat arrays of 4 floats per element. */
  vectorArrays?: Record<string, number[]>;
  /** Colour properties: any colour OneJS takes (hex, rgb(), a CSS name, [r, g, b, a]). */
  colors?: Record<string, ColorInput>;
  /**
   * Texture properties. A string names a built-in procedural texture
   * ("noise", "noise:2", "flame-mask", "radial-mask"); anything else is
   * treated as a CS Texture. Built-ins mean an effect can ship with no art.
   */
  textures?: Record<string, string | unknown>;
  /** Gradient stops built into a 256x1 ramp texture. Alpha is carried through. */
  ramp?: ColorInput[];
  /** Shader property the ramp binds to. Default "_Ramp". */
  rampProperty?: string;
  /** Freeze the effect's clock. */
  paused?: boolean;
}

/** Internal props for the ojs-shaderfx intrinsic element */
export interface ShaderEffectIntrinsicProps extends ShaderEffectProps { }
