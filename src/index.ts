// Components
export {
  View,
  Text,
  Label,
  Button,
  TextField,
  Toggle,
  Slider,
  ScrollView,
  Image,
  ListView,
  TreeView,
  FrostedGlass,
  clearImageCache,
  setImageBase,
  createComponent,
} from './components';

// Custom Element Registration
export { registerElement } from 'onejs-elements/host-config';

// Renderer
export { render, unmount, unmountAll, createPortal, flushSync, batchedUpdates, getDebugInfo } from './renderer';

// Portals
export { Portal } from './portal';
export type { PortalProps } from './portal';

// Error Handling
export { ErrorBoundary, formatError } from './error-boundary';
export type { ErrorBoundaryProps, FallbackProps, ErrorBoundaryResetDetails } from './error-boundary';

// Responsive Design
export {
  ScreenProvider,
  useBreakpoint,
  useScreenSize,
  useResponsive,
  useMediaQuery,
  BREAKPOINTS,
} from './screen';

export type {
  ScreenContextValue,
  ScreenProviderProps,
  BreakpointName,
} from './screen';

// Vector Drawing
export { useVectorContent } from './vector';
export { Transform2D, TransformedPath } from './transform';
export type { PathSink } from './transform';

// Batched vector drawing: single-crossing command buffer (see painter.ts)
export { Painter, drawing, useDrawing, batchedVisualContent, useBatchedVectorContent } from './painter';

// Colours
export { toRGBA, NAMED_COLORS } from 'onejs-elements/color';
export type { ColorInput, RGBA } from 'onejs-elements/color';

// Frames
export { useFrame, setFrameClock } from './frame';
export type { FrameClock, FrameCallback } from './frame';

// 2D particle engine control plane (C#-owned sim/render; see OneJS Runtime/Particles)
export { createParticles, useParticles, toWire } from './particles';
export type {
  ParticlesConfig,
  EmitterConfig,
  EmitterShape,
  ParticlesHandle,
  EmitterHandle,
  BurstOptions,
  ParticleRange,
  ParticleColor,
  AttractConfig,
  AttractEase,
  EdgeMode,
  SheetConfig,
} from './particles';

// Shader-driven procedural effects (C#-owned blit; see OneJS Runtime/ShaderFX)
export { ShaderEffect, ShaderProgram, TextureFX, Flame } from './components';
export type { FlameProps, TextureFXProps } from './components';
export { TextureFXBuilder, buildTextureFX, MAX_TEXTUREFX_LAYERS } from './texturefx';
export type { TextureFXBuild, LayerHandle, TextureFXNoise, TextureFXBlend, TextureFXStop, TextureFXStops, NoiseOptions, ShapeOptions, BlendMode, ShapeKind, SDFKind, SDFParams, SDFCommonOptions } from './texturefx';
export type { ShaderEffectProps, ShaderProgramProps, CompiledProgram, EncodedProgram } from './types';
export { usePass, createPass, Pass, DrawnPass } from './pass';
export { LENT_TEXTURE, isLentTexture } from 'onejs-elements/shader-props';
export { PASS_THROUGH_CLASS } from 'onejs-elements/class-names';
export type { LentTexture } from 'onejs-elements/shader-props';
export type { PassOptions } from './pass';

// Sync Hooks & C# Interop Utilities
export { useFrameSync, useFrameSyncWith, useThrottledSync, useEventSync, useKept, toArray } from './hooks';
export type { EventSource } from './hooks';

// Types
export type {
  Texture,
  Font,
  ViewStyle,
  // Event data types
  PointerEventData,
  MouseEventData,
  WheelEventData,
  KeyEventData,
  ChangeEventData,
  FocusEventData,
  InputEventData,
  GeometryEventData,
  NavigationEventData,
  NavigationDirection,
  TransitionEventData,
  // Event handler types
  PointerEventHandler,
  MouseEventHandler,
  WheelEventHandler,
  KeyEventHandler,
  ChangeEventHandler,
  FocusEventHandler,
  InputEventHandler,
  GeometryEventHandler,
  NavigationEventHandler,
  TransitionEventHandler,
  // Component props
  BaseProps,
  ViewProps,
  TextProps,
  LabelProps,
  ButtonProps,
  TextFieldProps,
  ToggleProps,
  SliderProps,
  ScrollViewProps,
  ImageProps,
  ListViewProps,
  ListViewCommonProps,
  ListViewImperativeProps,
  ListViewRenderProps,
  TreeViewProps,
  TreeViewCommonProps,
  TreeViewImperativeProps,
  TreeViewRenderProps,
  TreeViewItem,
  FrostedGlassProps,
  // Container type for render()
  RenderContainer,
  // Element types for refs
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
  // Vector drawing types
  Vector2,
  Color,
  Angle,
  ArcDirection,
  Painter2D,
  MeshGenerationContext,
  GenerateVisualContentCallback,
} from './types';
