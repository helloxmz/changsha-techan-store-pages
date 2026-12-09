import {mountPlanPage} from '../pages/PlanPage';
import {loadDesign, showDataError} from '../data/readData';
import {renderPlan} from '../render/store/planDrawing';

mountPlanPage(document.getElementById('app'));
try {
  const {storeData, componentCatalog} = await loadDesign(new URLSearchParams(location.search).get('store')
    ?? decodeURIComponent(location.pathname.split('/').at(-2)));
  renderPlan(storeData, componentCatalog);
} catch (error) {
  showDataError(error);
}
