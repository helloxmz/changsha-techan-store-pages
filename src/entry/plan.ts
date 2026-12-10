import {mountPlanPage} from '../pages/PlanPage';
import {loadDesign, showDataError} from '../data/readData';
import {renderPlan} from '../render/store/planDrawing';

mountPlanPage(document.getElementById('app'));
try {
  // 平面图只用 layout + 组件定义，不需要配色方案（3.5KB）与跨店用量。
  const {storeData, componentCatalog} = await loadDesign(new URLSearchParams(location.search).get('store')
    ?? decodeURIComponent(location.pathname.split('/').at(-2)), {presets: false, usage: false});
  renderPlan(storeData, componentCatalog);
} catch (error) {
  showDataError(error);
}
