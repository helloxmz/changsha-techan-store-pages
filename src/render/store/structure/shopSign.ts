// 门头墙垛：临街入口两侧的米白墙体。
//
// 招牌板已抽成店铺组件（kind: 'shop-sign'，见 domain/components/shopSignBoard.ts），
// 这里只剩结构部分——墙垛属于门头实体，不是可摆放的家具，所以仍由 layout.sign.pillars 驱动。
export function createSignPillars({scene, storeData, block}) {
  const spec = storeData.sign ?? {};
  const pillarColor = spec.pillarColor ?? '#efe5d5';
  // 墙垛位置来自 layout.sign.pillars（[x, y, w, d, 高]），不内置具体门店坐标。
  const pillars = spec.pillars ?? [];
  const pillarInfo = spec.pillarInfo ?? '门头两侧米白墙垛，墙垛宽度暂按模型示意。';
  for (const [px, py, pw, pd, ph] of pillars) {
    block(px, py, pw, pd, 0, ph, pillarColor, scene, pillarInfo);
  }
}
