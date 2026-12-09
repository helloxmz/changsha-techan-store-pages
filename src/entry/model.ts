import {mountModelPage} from '../pages/ModelPage';
import {loadDesign, openPreferences} from '../data/readData';

const params = new URLSearchParams(location.search);
// 单入口：门店来自 ?store=；路径回退兼容旧链接。
const storeName = params.get('store') ?? decodeURIComponent(location.pathname.split('/').at(-2));
const embedded = params.has('store-preview') || params.has('component-preview');
// 嵌入到首页卡片 / 组件预览时先隐藏页面外壳（工具条、状态文字）。
// 原先由场景在构建后加这个 class，加载期间会把整条工具栏闪出来。
if (embedded) document.documentElement.classList.add('component-preview');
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
    // 数据读不到时把原因交给画布渲染：只往页面顶部插一段文字的话，
    // 加载动画会一直转下去，看起来像还没加载完。
    console.error(error);
    controls.update({loadingText: '', loadError: '无法读取 SQLite 数据。请通过网站地址打开页面并刷新重试。'});
    return;
  }
  controls.update({
    catalog: design.componentCatalog.map(({id, name, width_m, depth_m, height_m, kind, category}) =>
      ({id, name, width_m, depth_m, height_m, kind, category})),
    loadingText: '正在初始化 3D 渲染器…',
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
    controls.update({loadingText: '正在创建渲染器…'});
    const graphics = await createRenderer();
    renderer = graphics.renderer;
    controls.update({backend: graphics.backend, loadingText: '正在生成门店模型…'});

    message = '无法初始化门店 3D 模型。请刷新页面重试。';
    renderStoreModel({controls, THREE, renderer, backend: graphics.backend, loadEnhancedRendering, modelPreferences, ...design});
  } catch (error) {
    console.error(error);
    // 失败原因交给页面渲染（画布内的 role="alert"），避免直接改 React 管理的节点。
    controls.update({ready: false, backend: '', loadingText: '', loadError: message});
    renderer?.dispose();
  }
}

await startModel();
