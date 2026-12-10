import type {ComponentRecord, Fixture, StoreData} from '../../types';

export function createFixtureResolver(componentCatalog: ComponentRecord[]) {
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
      // 语义默认随组件走，但允许"这一次摆放"覆盖底标高：
      // 礼品盒放在 2.15 m 的挂架顶上、也能放在 0.9 m 的台面上，
      // 那是摆放位置决定的，不属于组件本身的定义。
      baseElevation: item.baseElevation ?? component.baseElevation ?? 0,
      collision: component.collision !== false,
      wallFinish: component.wallFinish === true,
      style: {...component.style, ...item.style},
      trayRows: item.trayRows ?? component.tray_rows
    };
  }
  return resolveFixture;
}
