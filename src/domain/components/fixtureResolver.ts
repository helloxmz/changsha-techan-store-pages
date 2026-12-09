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
      // 语义随组件走：底标高、是否参与碰撞、是否墙面饰面
      baseElevation: component.baseElevation ?? 0,
      collision: component.collision !== false,
      wallFinish: component.wallFinish === true,
      style: {...component.style, ...item.style},
      trayRows: item.trayRows ?? component.tray_rows
    };
  }
  return resolveFixture;
}
