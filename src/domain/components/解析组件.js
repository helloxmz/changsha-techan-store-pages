export function createFixtureResolver(componentCatalog) {
  const componentById = new Map(componentCatalog.map(component => [component.id, component]));

  function resolveFixture(item, scale) {
    if (!item.componentId) return item;
    const component = componentById.get(item.componentId);
    if (!component) throw new Error(`未知组件 ${item.componentId}（构件 ${item.id}）`);
    return {
      ...item,
      name: item.name ?? component.name,
      w: item.w ?? component.width_m * scale.x,
      d: item.d ?? component.depth_m * scale.y,
      height: item.height ?? component.height_m,
      kind: component.kind,
      style: {...component.style, ...item.style},
      trayRows: item.trayRows ?? component.tray_rows
    };
  }
  return resolveFixture;
}
