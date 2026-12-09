// 领域模型：数据库形状与页面/场景之间交换的状态。
// 这些都是真实表结构或真实返回值的映射，不是占位。

/** 平面坐标（单位由 stores.layout.scale 换算，不是毫米）。 */
export interface Point {
  x: number;
  y: number;
}

/** 门店轮廓上的一个点，[x, y] 平面坐标。 */
export type FootprintPoint = [number, number];

export interface StoreSign {
  width?: number;
  height?: number;
  bottom?: number;
  center?: number;
  planScale?: number;
  boardPlanY?: number;
  boardPlanDepth?: number;
  facePlanY?: number;
  boardColor?: string;
  borderColor?: string;
  pillarColor?: string;
  pillars?: [number, number, number, number, number][];
  pillarInfo?: string;
}

export interface StoreTitle {
  text?: string;
  glyphWidth?: number;
  gap?: number;
  color?: string;
}

export interface StoreStorage {
  wallHeight?: number;
  curtainHeight?: number;
  floorColor?: string;
  wallColor?: string;
}

/** stores.layout 的 JSON 形状。 */
export interface StoreLayout {
  scale: Point;
  roomHeight?: number;
  footprint: FootprintPoint[];
  storefront?: {x: number; y: number; w: number; d: number};
  rearBoundary?: number;
  partitionThickness?: number;
  cabinets?: {base?: number; upper?: number; openDisplay?: boolean};
  island?: {tiers: [number, number, number][]};
  tracks?: {xs: number[]; start: number; length: number; firstLamp: number; pitch: number; count: number; drop: number};
  signs?: [string, number, number, number][];
  points?: unknown[];
  shopTitle?: StoreTitle;
  sign?: StoreSign;
  storage?: StoreStorage;
  [key: string]: unknown;
}

/** 组件库记录（components 表）。 */
export interface ComponentRecord {
  id: string;
  name: string;
  kind?: string;
  category?: string;
  width_m?: number;
  depth_m?: number;
  height_m?: number;
  style?: Record<string, string>;
  baseElevation?: number;
  collision?: boolean;
  wallFinish?: boolean;
  [key: string]: unknown;
}

/** 摆位记录（fixtures 表解析后）。x/y 是未旋转矩形左下角。 */
export interface Fixture {
  id: string;
  name: string;
  componentId?: string;
  kind?: string;
  x: number;
  y: number;
  w: number;
  d: number;
  rot?: number;
  height?: number;
  side?: string;
  removed?: boolean;
  rawKeys?: string[];
  baseElevation?: number;
  collision?: boolean;
  wallFinish?: boolean;
  [key: string]: unknown;
}

/** 构件摘要：面板与调试用，尺寸换算成米。 */
export interface FixtureSummary {
  id: string;
  name: string;
  componentId: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  d: number;
  rot: number;
  width: number;
  depth: number;
  left: number;
  front: number;
  baseElevation: number;
  collision: boolean;
  wallFinish: boolean;
}

/** loadDesign 的返回值。 */
export interface StoreData {
  name: string;
  layout: StoreLayout;
  scale: Point;
  footprint: FootprintPoint[];
  roomHeight?: number;
  partitionThickness?: number;
  storefront: {x: number; y: number; w: number; d: number};
  island?: {tiers: [number, number, number][]};
  tracks?: StoreLayout['tracks'];
  signs?: [string, number, number, number][];
  cabinets?: {base?: number; upper?: number; openDisplay?: boolean};
  shopTitle?: StoreTitle;
  sign?: StoreSign;
  storage?: StoreStorage;
  fixtures: Fixture[];
  [key: string]: unknown;
}

export interface DesignData {
  storeData: StoreData;
  componentCatalog: ComponentRecord[];
  finishPresets: Record<string, unknown>[];
  usage: Record<string, Record<string, string[]>>;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  form: string;
}

export interface FinishPreset {
  schemaVersion: number;
  style: {id: string; name: string; description?: string};
  materials: Record<string, Record<string, number | string>>;
}

/** 模型页状态容器快照。 */
export interface ModelState {
  ready: boolean;
  backend: string;
  message: string;
  storeName: string;
  catalog: ComponentRecord[];
  fixtures: FixtureSummary[];
  editing: boolean;
  layoutDirty: boolean;
  selectedFixture: FixtureSummary | null;
  selectedIds: string[];
  selectedCount: number;
  selectionGap: {horizontal: number; vertical: number; stacked?: boolean} | null;
  autosaveAt: number;
  dragMeasure: {x: number; y: number; text: string; tone: string; side: string}[];
  canUndo: boolean;
  canRedo: boolean;
  toggles: Record<string, boolean>;
  [key: string]: unknown;
}

export type Unsubscribe = () => void;

export interface ModelControls {
  getSnapshot(): ModelState;
  subscribe(listener: () => void): Unsubscribe;
  update(patch: Partial<ModelState>): void;
  actions: Record<string, (...args: any[]) => any>;
}
