import {mountModelPage} from '../../../src/pages/ModelPage.jsx';
import {loadDesign, showDataError, openPreferences} from '../../../数据/读取数据.js';

const storeName = decodeURIComponent(location.pathname.split('/').at(-2));
const params = new URLSearchParams(location.search);
const embedded = params.has('store-preview') || params.has('component-preview');
const controls = mountModelPage(document.getElementById('app'), {
  storeName,
  editing: params.has('edit') && !embedded,
});
// 开发环境暴露控制器，便于自动化测试拖动与保存。
if (import.meta.env.DEV) window.__storeEditor = controls;

async function startModel() {
  let design;
  try {
    design = await loadDesign(storeName);
  } catch (error) {
    showDataError(error);
    return;
  }
  controls.update({
    catalog: design.componentCatalog.map(({id, name, width_m, depth_m, height_m, kind, category}) =>
      ({id, name, width_m, depth_m, height_m, kind, category})),
  });

  let renderer;
  let message = '无法加载 3D 模型脚本。请刷新页面重试。';
  try {
    const {THREE, createRenderer, loadEnhancedRendering} = await import('../../../渲染/浏览器入口.js');
    const {renderStoreModel} = await import('../../../渲染/门店/店铺场景.js');
    const modelPreferences = embedded ? {} : await openPreferences().catch(error => {
      console.warn('无法读取模型偏好，使用默认设置。', error);
      return {};
    });

    message = '无法启动 3D 渲染器。请检查浏览器的图形加速设置。';
    const graphics = await createRenderer();
    renderer = graphics.renderer;
    controls.update({backend: graphics.backend});

    message = '无法初始化门店 3D 模型。请刷新页面重试。';
    renderStoreModel({controls, THREE, renderer, backend: graphics.backend, loadEnhancedRendering, modelPreferences, ...design});
  } catch (error) {
    console.error(error);
    controls.update({ready: false, backend: ''});
    const notice = document.createElement('p');
    notice.className = 'error';
    notice.setAttribute('role', 'alert');
    notice.textContent = message;
    document.querySelector('#viewport').append(notice);
    renderer?.dispose();
  }
}

await startModel();
