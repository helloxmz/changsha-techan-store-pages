import {mountPlanPage} from '../../../src/pages/PlanPage.jsx';
import {loadDesign, showDataError} from '../../../数据/读取数据.js';
import {renderPlan} from '../../../渲染/门店/平面绘制.js';

mountPlanPage(document.getElementById('app'));
try {
  const {storeData, componentCatalog} = await loadDesign(decodeURIComponent(location.pathname.split('/').at(-2)));
  renderPlan(storeData, componentCatalog);
} catch (error) {
  showDataError(error);
}
