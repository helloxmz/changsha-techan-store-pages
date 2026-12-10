// 组件预览页地址与规格文本。
//
// 列表卡片不再渲染 3D 缩略图：几十张卡各开一个 WebGPU 上下文代价太高，
// 现在缩略图只出现在"点开卡片后的详情"里（详情用 iframe 打开同一个预览页）。
// 所以这里只留地址拼装与尺寸格式化，原来的隐藏 iframe 截图队列已删除。
export const modelUrl = (store: string) => '?page=model&store=' + encodeURIComponent(store);

export const previewUrl = (store: string, id: string) =>
  modelUrl(store) + '&component-preview=' + encodeURIComponent(id);

export const sizeOf = (component: {width_m?: number | null; depth_m?: number | null; height_m?: number | null}) =>
  [component.width_m, component.depth_m, component.height_m]
    .filter((value): value is number => typeof value === 'number')
    .map(value => value.toFixed(2))
    .join(' × ');

// 列表卡片的静态缩略图：由 scripts/build-thumbnails.mjs 预先生成（WebP）。
// 文件名运行期才知道，用 glob 拿打包后的 URL；没有对应图片时调用方回退到文字块。
const thumbnailFiles = import.meta.glob('../../data/thumbnails/*.webp', {
  query: '?url', import: 'default', eager: true,
}) as Record<string, string>;

export function componentThumbnail(id: string): string | null {
  return thumbnailFiles['../../data/thumbnails/component-' + id + '.webp'] ?? null;
}

export function productThumbnail(id: string): string | null {
  return thumbnailFiles['../../data/thumbnails/product-' + id + '.webp'] ?? null;
}

/** 门店缩略图按分片名索引（store-1.json → store-1.webp），由调用方从索引里取。 */
export function storeThumbnail(file: string | undefined): string | null {
  if (!file) return null;
  const name = file.replace(/\.json$/, '.webp');
  return thumbnailFiles['../../data/thumbnails/' + name] ?? null;
}
