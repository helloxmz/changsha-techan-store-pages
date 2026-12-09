// 模型页的状态容器：页面与场景通过它交换状态和动作。
export const layers = {
  labels: '柜号', outlets: '插座（P）', cameras: '摄像头（C）', 'product-signs': '商品吊牌',
  'track-lights': '吊装轨道射灯', 'left-wall': '左墙面', 'right-wall': '右墙面', ceiling: '天花板',
  'room-height': '店内总高', upper: '05A、06A 上柜',
};

import type {ModelControls, ModelState} from '../types';

export function createModelControls(initial: Partial<ModelState> = {}): ModelControls {
  const listeners = new Set<() => void>();
  let state = {
    palette: 'warm-gray', view: 'overview', pan: false, ready: false, enhanced: false, busy: false,
    message: '', backend: '', roomHeight: 3.30, presets: [],
    loadingText: '正在载入门店数据…', loadError: '',
    editing: false, layoutDirty: false, fixtures: [], selectedFixture: null,
    canUndo: false, canRedo: false, selectedCount: 0, selectedIds: [], selectionGap: null, autosaveAt: 0, dragMeasure: [],
    storeName: '', catalog: [],
    ...initial,
    toggles: Object.fromEntries(Object.keys(layers).map(id => [id, id !== 'ceiling' && id !== 'right-wall'])),
  };
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(patch) {
      state = {...state, ...patch};
      for (const listener of listeners) listener();
    },
    actions: {},
  };
}
