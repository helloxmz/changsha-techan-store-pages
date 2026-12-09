// 首页门店卡的 3D 预览：惰性 iframe，进入视口才加载模型页。
export function StorePreview({name}) {
  // 单入口：预览也是同一个页面，靠参数区分嵌入模式。
  const src = '?page=model&store=' + encodeURIComponent(name) + '&store-preview';
  return <iframe className="store-preview" loading="lazy"
    title={name + ' 3D 预览，可拖动旋转'} src={src} />;
}

