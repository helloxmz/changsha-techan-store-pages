// 布局计算：吸附、包围盒、碰撞、净距与摘要。纯函数，不碰场景对象，
// 换一家门店只要换 storeData 就能复用。

export function createLayoutMath({storeData, isPlaced = () => true}) {
  const {scale, footprint = []} = storeData;

  const toMetersX = units => units / scale.x;
  const toMetersY = units => units / scale.y;
  const mmToUnitsX = mm => mm / 1000 * scale.x;
  const mmToUnitsY = mm => mm / 1000 * scale.y;

  const SNAP_X = mmToUnitsX(10);   // 松手吸附 10 mm
  const SNAP_Y = mmToUnitsY(10);
  const NUDGE_X = mmToUnitsX(50);  // 方向键 50 mm
  const NUDGE_Y = mmToUnitsY(50);
  const NUDGE_FINE_X = mmToUnitsX(10);
  const NUDGE_FINE_Y = mmToUnitsY(10);

  const BASE_ELEVATION = {upper: .70, vacuum: .84, 'drip-tray': .23};
  const ACCESSORY_KINDS = new Set(['drip-tray']);      // 挂在别的构件里的配件
  const WALL_FINISH_KINDS = new Set(['changsha-wall']); // 贴墙饰面，不算落地柜
  const VERTICAL_TOLERANCE = .02;                       // m，接触不算重叠
  const OVERLAP_TOLERANCE = mmToUnitsX(30);             // 30 mm 施工容差
  const AISLE_HINT = .9;                                // m，通道建议宽度
  const EQUAL_TOLERANCE = .02;                          // m，左右净距差 2 cm 内视为等距

  const WALL = {left: 90, right: 1058, back: -484, front: 1982};
  const ORIGIN = {x: 574, y: 749};

  function insideFootprint(cx, cy) {
    let inside = false;
    for (let i = 0, j = footprint.length - 1; i < footprint.length; j = i++) {
      const [xi, yi] = footprint[i];
      const [xj, yj] = footprint[j];
      if ((yi > cy) !== (yj > cy) && cx < (xj - xi) * (cy - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // 任意角度的轴对齐包围盒，90° 的整数倍只是它的特例。
  function rotatedHalf(f) {
    const rad = (Number(f.rot) || 0) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    return {x: (f.w * cos + f.d * sin) / 2, y: (f.w * sin + f.d * cos) / 2};
  }

  function fixtureReachable(cx, cy, f) {
    if (!footprint.length) return true;
    const half = rotatedHalf(f);
    const hx = Math.max(half.x - mmToUnitsX(40), 0);
    const hy = Math.max(half.y - mmToUnitsY(40), 0);
    return [[0, 0], [-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy]]
      .every(([dx, dy]) => insideFootprint(cx + dx, cy + dy));
  }

  // 拖到墙边时贴墙滑动：先把中心夹回包围盒，再处理 L 形缺口。
  function clampCenter(f, cx, cy) {
    if (!footprint.length) return {x: cx, y: cy};
    const half = rotatedHalf(f);
    const xs = footprint.map(([x]) => x);
    const ys = footprint.map(([, y]) => y);
    let x = Math.min(Math.max(cx, Math.min(...xs) + half.x), Math.max(...xs) - half.x);
    let y = Math.min(Math.max(cy, Math.min(...ys) + half.y), Math.max(...ys) - half.y);
    if (y + half.y > 1779 && x - half.x < 196) x = 196 + half.x;
    return {x, y};
  }

  function verticalRange(f) {
    const base = BASE_ELEVATION[f.kind] ?? 0;
    const height = Number(f.height) > 0 ? Number(f.height) : 2.15;
    return {min: base, max: base + height};
  }

  function planBox(f, cx, cy) {
    const half = rotatedHalf(f);
    return {minX: cx - half.x, maxX: cx + half.x, minY: cy - half.y, maxY: cy + half.y};
  }

  // 平面相交 + 垂直区间相交才算重叠；ignore 用于整组拖动时忽略同组成员。
  function findBlocker(f, cx, cy, ignore) {
    if (ACCESSORY_KINDS.has(f.kind) || WALL_FINISH_KINDS.has(f.kind)) return null;
    const a = planBox(f, cx, cy);
    const rangeA = verticalRange(f);
    for (const other of storeData.fixtures) {
      if (other === f || other.removed) continue;
      if (ignore?.has(other)) continue;
      if (ACCESSORY_KINDS.has(other.kind) || WALL_FINISH_KINDS.has(other.kind)) continue;
      const rangeB = verticalRange(other);
      const overlapHeight = Math.min(rangeA.max, rangeB.max) - Math.max(rangeA.min, rangeB.min);
      if (overlapHeight <= VERTICAL_TOLERANCE) continue;
      const b = planBox(other, other.x + other.w / 2, other.y + other.d / 2);
      const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const overlapZ = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
      if (overlapX > OVERLAP_TOLERANCE && overlapZ > OVERLAP_TOLERANCE) return other;
    }
    return null;
  }

  function isFreeCenter(f, x, y, ignore) {
    return fixtureReachable(x, y, f) && !findBlocker(f, x, y, ignore);
  }

  // 从 from 到 to 二分，找最远的可放置点：撞到柜子或墙就贴住停下。
  function slideUntilContact(f, from, to) {
    const free = (x, y) => isFreeCenter(f, x, y);
    if (free(to.x, to.y)) return {x: to.x, y: to.y};
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 14; i++) {
      const t = (lo + hi) / 2;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      if (free(x, y)) lo = t;
      else hi = t;
    }
    return {x: from.x + (to.x - from.x) * lo, y: from.y + (to.y - from.y) * lo};
  }

  function summarize(f) {
    const center = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    return {
      id: f.id, name: f.name, componentId: f.componentId ?? '', kind: f.kind ?? '',
      x: f.x, y: f.y, w: f.w, d: f.d, rot: Number(f.rot) || 0,
      // 以下为米：占位尺寸，以及距左墙、入口侧墙的距离。
      width: toMetersX(f.w), depth: toMetersY(f.d),
      left: toMetersX(center.x - WALL.left), front: toMetersY(WALL.front - center.y),
    };
  }

  // 拖动时量四边到最近邻件（含墙）的净距。
  function measureNeighbors(f, cx, cy) {
    const box = planBox(f, cx, cy);
    const result = {left: null, right: null, back: null, front: null};
    const consider = (side, gap, name) => {
      if (gap < 0) return;
      if (!result[side] || gap < result[side].gap) result[side] = {gap, name};
    };
    for (const other of storeData.fixtures) {
      if (other === f || other.removed || !isPlaced(other)) continue;
      if (ACCESSORY_KINDS.has(other.kind) || WALL_FINISH_KINDS.has(other.kind)) continue;
      const b = planBox(other, other.x + other.w / 2, other.y + other.d / 2);
      const sameRow = b.maxY > box.minY && b.minY < box.maxY;
      const sameColumn = b.maxX > box.minX && b.minX < box.maxX;
      if (sameRow) {
        if (b.maxX <= box.minX) consider('left', (box.minX - b.maxX) / scale.x, other.name ?? other.id);
        if (b.minX >= box.maxX) consider('right', (b.minX - box.maxX) / scale.x, other.name ?? other.id);
      }
      if (sameColumn) {
        if (b.maxY <= box.minY) consider('back', (box.minY - b.maxY) / scale.y, other.name ?? other.id);
        if (b.minY >= box.maxY) consider('front', (b.minY - box.maxY) / scale.y, other.name ?? other.id);
      }
    }
    consider('left', (box.minX - WALL.left) / scale.x, '左墙');
    consider('right', (WALL.right - box.maxX) / scale.x, '右墙');
    consider('back', (box.minY - WALL.back) / scale.y, '后墙');
    consider('front', (WALL.front - box.maxY) / scale.y, '前墙');
    return result;
  }

  return {
    toMetersX, toMetersY, mmToUnitsX, mmToUnitsY,
    SNAP_X, SNAP_Y, NUDGE_X, NUDGE_Y, NUDGE_FINE_X, NUDGE_FINE_Y,
    BASE_ELEVATION, ACCESSORY_KINDS, WALL_FINISH_KINDS,
    VERTICAL_TOLERANCE, OVERLAP_TOLERANCE, AISLE_HINT, EQUAL_TOLERANCE,
    WALL, ORIGIN,
    insideFootprint, rotatedHalf, fixtureReachable, clampCenter,
    verticalRange, planBox, findBlocker, isFreeCenter, slideUntilContact,
    summarize, measureNeighbors,
  };
}
