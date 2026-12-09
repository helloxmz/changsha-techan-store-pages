import {mountPlanPage} from '../pages/PlanPage';
import {loadDesign, showDataError} from '../data/读取数据';
import {renderPlan} from '../render/门店/平面绘制';

mountPlanPage(document.getElementById('app'));
try {
  const {storeData, componentCatalog} = await loadDesign(new URLSearchParams(location.search).get('store')
    ?? decodeURIComponent(location.pathname.split('/').at(-2)));
  renderPlan(storeData, componentCatalog);
} catch (error) {
  showDataError(error);
}
