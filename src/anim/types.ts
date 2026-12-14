export interface Point {
  x: number;
  y: number;
  z?: number;
  pressure?: number;
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
}

export interface Transform {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  skewX?: number;
  skewY?: number;
  rotateX?: number;
  rotateY?: number;
  width?: number;
  height?: number;
}

export interface Transform3D {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface Pivot {
  id: string;
  name: string;
  localX: number;
  localY: number;
  locked?: boolean;
}

export interface Bone {
  id: string;
  name?: string;
  startObjectId: string;
  endObjectId: string;
  startPivotId?: string;
  endPivotId?: string;
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  length?: number;
  angle?: number;
  parentId?: string | null;
  color?: string;
  ikEnabled?: boolean;
}

export interface View360 {
  id: string;
  angle: number;
  label: string;
  drawingId: string;
}

export interface VectorObject {
  id: string;
  name: string;
  type: 'stroke' | 'shape' | 'image' | '3d' | '360_container' | 'group' | 'text';
  shapeType?: 'rect' | 'circle' | 'triangle' | 'star' | 'polygon' | 'line';
  shape3DType?: 'car' | 'character' | 'chair' | 'sphere' | 'box' | 'sword' | 'custom';
  points: Point[];
  subPaths?: Point[][];
  subPathFills?: { [idx: number]: string };
  subPathStrokes?: { [idx: number]: { strokeColor?: string; strokeWidth?: number } };
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity?: number;
  fillColor: string;
  opacity: number;
  isClosed?: boolean;
  transform: Transform;
  transform3D?: Transform3D;
  vertices3D?: { x: number; y: number; z: number }[];
  faces3D?: { indices: number[]; color?: string }[];
  subPaths3D?: { x: number; y: number; z: number }[][];
  bones3D?: any[];
  depth3D?: number;
  extrusionColor?: string;
  fillGaps3D?: boolean;
  wireframeMode?: boolean;
  lightingMode?: string;
  imageUrl?: string;
  _cachedImg?: HTMLImageElement;
  pivots?: Pivot[];
  pins?: { id: string; x: number; y: number; origX: number; origY: number }[];
  parentId?: string | null;
  childrenIds?: string[];
  layerId?: string;
  isLocked?: boolean;
  isHidden?: boolean;
  attachedGroupId?: string;
  views360?: View360[];
  currentAngle360?: number;
  lassoFills?: { points: Point[]; color: string }[];
  hiddenLassoRegions?: Point[][];
  keepOnlyLassoRegions?: Point[][];
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  tintColor?: string;
  tintIntensity?: number;
  rimLightColor?: string;
  rimLightIntensity?: number;
  blur?: number;
  blendMode?: GlobalCompositeOperation | string;
  brushType?: BrushSettings['brushType'];
  deform?: any;
  meshState?: any;
  smartWarp?: any;
  cageState?: any;
  [key: string]: any;
}

export interface Layer {
  id: string;
  name: string;
  zIndex: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: string;
  isHidden?: boolean;
}

export interface Frame {
  index: number;
  objects: { [id: string]: VectorObject };
  label?: string;
  isKeyframe?: boolean;
}

export interface BrushSettings {
  brushType: 'solid' | 'airbrush' | 'calligraphy' | 'marker' | 'charcoal' | 'neon' | 'pixel';
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  hardness: number;
  blur: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  randomRotation: boolean;
  randomSize: boolean;
  scatter: number;
  streamline: number;
}

export interface EraserSettings {
  radius: number;
  mode: 'cut' | 'soft' | 'stroke';
  eraseActiveLayerOnly: boolean;
  hardness: number;
  feather: number;
  deleteEntireStroke: boolean;
}

export interface KnifeSettings {
  cutMode: 'line' | 'freehand';
  separateDistance: number;
  keepSide: 'both' | 'left' | 'right';
  smoothCut: boolean;
}

export interface PivotSettings {
  snapToGrid: boolean;
  gridResolution: number;
  showCrosshair: boolean;
  relativeToBBox: boolean;
}

export interface MLSettings {
  stabilizerStrength: number;
  autoShapeDetection: boolean;
  confidenceThreshold: number;
  spatialGridActive: boolean;
  smartSubdivision: boolean;
}

export interface LiquifyBrushSettings {
  brushSize: number;
  brushStrength: number;
  brushMode: 'push' | 'bloat' | 'pinch' | 'twirl' | 'smooth';
}

export interface RealismSettings {
  autoTaperEnabled: boolean;
  minThickness: number;
  maxThickness: number;
  thinningFactor: number;
  autoShadingEnabled: boolean;
  shadingLightAngle: number;
  shadingHighlightOpacity: number;
  shadingShadowOpacity: number;
  microJitterEnabled: boolean;
  microJitterAmount: number;
  paperGrainEnabled: boolean;
  paperGrainIntensity: number;
  inkBleedEnabled: boolean;
  inkBleedBlur: number;
  inkBleedOpacity: number;
  inkBleedWidthOffset: number;
}

export interface PointShapeNode {
  id: string;
  x: number;
  y: number;
  selected?: boolean;
}

export interface PointShapeState {
  mode: 'place' | 'move' | 'sculpt' | 'delete';
  nodes: PointShapeNode[];
  selectedNodeId: string | null;
  showPoints: boolean;
  showStrokes: boolean;
  autoJoin: boolean;
  isClosed: boolean;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  targetDrawingId: string | null;
  brushRadius: number;
  brushStrength: number;
  brushType: 'push' | 'pull' | 'smooth' | 'inflate';
  lowPolyMode: boolean;
  minDistance: number;
  maxNodes: number;
  simplifyTolerance: number;
}

export interface SculptBrushState {
  brushRadius: number;
  brushStrength: number;
  brushMode: 'expand' | 'contract' | 'smooth' | 'push';
  autoTargetAll: boolean;
  autoCorrectStrokes: boolean;
}

export interface LineEditNode {
  id: string;
  x: number;
  y: number;
}

export interface LineEditState {
  active: boolean;
  targetDrawingId: string | null;
  nodes: LineEditNode[];
  isClosed: boolean;
  pullRadius: number;
  pullElasticity: number;
  subdivision: number;
  showNodes: boolean;
  preserveLength: boolean;
  smoothTension: number;
  mode: 'pull' | 'add' | 'remove';
}

/* ===== NEW HYPER-ENGINE & PRO STUDIO FEATURE TYPES ===== */

export type CameraEasing = 'linear' | 'easeInOut' | 'easeOut' | 'easeIn' | 'bounce';

export interface CameraKeyframe {
  frameIndex: number;
  x: number;
  y: number;
  zoom: number;
  rotation: number;
  shakeIntensity: number;
  shakeFrequency: number;
  easing: CameraEasing;
}

export interface EvaluatedCamera {
  x: number;
  y: number;
  zoom: number;
  rotation: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  shakeRotation: number;
}

export type ParticlePreset = 'fire' | 'rain' | 'snow' | 'sparks' | 'smoke' | 'confetti' | 'magic';

export interface ParticleEmitter {
  id: string;
  name: string;
  preset: ParticlePreset;
  x: number;
  y: number;
  width: number;
  rate: number;          // particles per second
  lifetime: number;      // seconds
  speed: number;         // px/sec
  angle: number;         // degrees (-90 = up, 90 = down)
  spread: number;        // degrees
  gravity: number;       // px/sec^2
  wind: number;          // px/sec^2
  startSize: number;
  endSize: number;
  startColor: string;
  endColor: string;
  opacity: number;
  blendMode: 'normal' | 'lighter' | 'screen';
  seed: number;
  enabled: boolean;
}

export type BooleanOpType = 'union' | 'subtract' | 'intersect' | 'exclude';

export interface AudioTrackState {
  id: string;
  fileName: string;
  duration: number;
  sampleRate: number;
  startFrame: number;
  volume: number;
  muted: boolean;
  peaks: number[];
  beatFrames: number[];
  showBeats: boolean;
}

export type EngineRenderMode = 'auto' | 'precision' | 'turbo' | 'hyper100k';

export interface EngineStats {
  fps: number;
  frameTimeMs: number;
  vectorObjects: number;
  bulkObjects: number;
  totalObjects: number;
  visibleObjects: number;
  culledObjects: number;
  activeParticles: number;
  activeTier: 'Precision Hybrid' | 'Turbo Hybrid' | 'Hyper GPU 100k';
  webglActive: boolean;
  quadtreeNodes: number;
  tileCacheActive: boolean;
  lodLevel: number;
  drawCalls: number;
}
