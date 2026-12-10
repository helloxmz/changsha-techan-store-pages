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
