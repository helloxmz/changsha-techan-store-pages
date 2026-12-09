// 首页门店卡的 3D 预览：惰性 iframe，进入视口才加载模型页。
export function StorePreview({name, directory}) {
  return <iframe className="store-preview" loading="lazy"
    title={name + ' 3D 预览，可拖动旋转'} src={directory + '模型.html?store-preview'} />;
}

