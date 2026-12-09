// 组件缩略图：用隐藏 iframe 打开预览页，截取 canvas 作为缩略图，按会话缓存。
export const modelUrl = store => '?page=model&store=' + encodeURIComponent(store);
export const previewUrl = (store, id) => modelUrl(store) + '&component-preview=' + encodeURIComponent(id);
export const sizeOf = component => [component.width_m, component.depth_m, component.height_m]
  .filter(value => value !== null).map(value => value.toFixed(2)).join(' × ');
let previewQueue = Promise.resolve();
const thumbnails = new Map();
const databaseUrl = new URL('../../data/store-design.sqlite', import.meta.url).href;

export function getThumbnail(store, id, style, isActive) {
  const key = JSON.stringify([databaseUrl, store, id, style.body, style.accent, style.finish]);
  if (thumbnails.has(key)) return Promise.resolve(thumbnails.get(key));
  const task = previewQueue.then(async () => {
    if (thumbnails.has(key)) return thumbnails.get(key);
    if (!isActive()) return undefined;
    const image = await captureThumbnail(store, id, style);
    if (image) {
      if (thumbnails.size >= 60) thumbnails.delete(thumbnails.keys().next().value);
      thumbnails.set(key, image);
    }
    return image;
  });
  previewQueue = task.catch(() => {});
  return task;
}

function captureThumbnail(store, id, style) {
  return new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.className = 'thumbnail-renderer';
    frame.title = '组件缩略图渲染';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    function finish(url) {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      frame.remove();
      resolve(url);
    }
    function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.id !== id) return;
      if (event.data.type === 'component-preview-ready') {
        frame.contentWindow.postMessage({type: 'component-thumbnail-request', id, style}, location.origin);
      } else if (event.data.type === 'component-thumbnail') {
        const {url} = event.data;
        finish(typeof url === 'string' && url.startsWith('data:image/png;base64,') ? url : null);
      }
    }
    const timeout = setTimeout(() => finish(null), 15000);
    window.addEventListener('message', receive);
    frame.src = previewUrl(store, id);
    document.body.append(frame);
  });
}

