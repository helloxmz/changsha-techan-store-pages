import {mountModelPage} from '../pages/ModelPage';
import {loadDesign, showDataError, openPreferences} from '../data/readData';

const params = new URLSearchParams(location.search);
// 单入口：门店来自 ?store=；路径回退兼容旧链接。
const storeName = params.get('store') ?? decodeURIComponent(location.pathname.split('/').at(-2));
const embedded = params.has('store-preview') || params.has('component-preview');
const controls = mountModelPage(document.getElementById('app'), {
  storeName,
  editing: params.has('edit') && !embedded,
});
// 开发环境暴露控制器，便于自动化测试拖动与保存。
declare global {
  interface Window { __storeEditor?: unknown }
}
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
    const {THREE, createRenderer, loadEnhancedRendering} = await import('../render/browserEntry');
    const {renderStoreModel} = await import('../render/store/storeScene');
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
