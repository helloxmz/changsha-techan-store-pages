import {mountModelPage} from '../../../src/ModelPage.jsx';
import {loadDesign, showDataError, openPreferences} from '../../../数据/读取数据.js';

const controls = mountModelPage(document.getElementById('app'));
try {
  const {THREE, createRenderer, loadEnhancedRendering} = await import('../../../渲染/浏览器入口.js');
  const {renderStoreModel} = await import('./店铺场景.js');
  const design = await loadDesign(decodeURIComponent(location.pathname.split('/').at(-3)));
  const {renderer, backend} = await createRenderer();
  const params = new URLSearchParams(location.search);
  const embedded = params.has('store-preview') || params.has('component-preview');
  const modelPreferences = embedded ? {} : await openPreferences();
  controls.update({backend});
  renderStoreModel({controls, THREE, renderer, backend, loadEnhancedRendering, modelPreferences, ...design});
} catch (error) {
  showDataError(error);
}
