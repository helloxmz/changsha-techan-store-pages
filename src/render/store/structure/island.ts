// 岛台：三层逐级内收的台面、前后各四扇门板与编号标签。
// 轮廓取自 fixture('08')（组件库预览时取该实例），层高与内收量取自 layout.island，
// 缺省沿用原逻辑。几何画进传入的 layer，挂载与生命周期交给 <StructureView>。
export function createIsland({
  THREE, layer, storeData, X, Z, mesh, color, slab, outline, badge,
  withCatalogFixture, fixtureOutline, islandTierOutline,
  wood, shelfWood, worktopWood, doorGreen, cabinetFinishRoles, ring, wrap,
}) {
  if (ring?.kind !== 'tiered-island' || !storeData.island?.tiers) return null;
  const info = ring.name + ' · ' + ring.info;
  withCatalogFixture(ring, () => {
    let base = 0;
    for (const [index, [height]] of storeData.island.tiers.entries()) {
      const shade = [wood, shelfWood, worktopWood][index];
      const outside = islandTierOutline(ring, index);
      const tier = slab(outside, [], base, height, shade, info, layer);
      if (base > 0) cabinetFinishRoles.set(tier.material, 'islandTop');
      outline(tier);
      base += height;
    }
    const ringOutline = fixtureOutline(ring);
    const ringBaseHeight = storeData.island.tiers[0][0];
    for (const [top, bottom, face] of [[ringOutline[7], ringOutline[6], -1], [ringOutline[2], ringOutline[3], 1]]) {
      const [x, y] = top;
      const length = bottom[1] - y;
      for (let bay = 0; bay < 4; bay++) {
        const z = y + (bay + .5) * length / 4;
        const panel = mesh(new THREE.PlaneGeometry((length / 4 - 7) / storeData.scale.y, ringBaseHeight),
          color(doorGreen), layer, info);
        panel.rotation.y = face * Math.PI / 2;
        panel.position.set(X(x) + face * .001, ringBaseHeight / 2, Z(z));
      }
    }
    badge('08', ring.x + ring.w / 2, ring.y + ring.d / 2, base + .17);
  });
  // 岛台同样是组件库构件：包成独立 Group 后可以被选中、拖动、旋转；组件库预览不包。
  return wrap ? wrap(ring) : null;
}
