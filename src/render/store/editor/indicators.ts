import type {Fixture} from '../../../types';

// 编辑模式的视觉指示：参考线、地面网格、落点轮廓、整组包围框、净距标签。
// 只操作传入的 scene/camera，不碰门店几何；换门店时同样复用。
export function createIndicatorLayer({
  THREE, scene, camera, surface, renderer, storeData, previewComponent, X, Z, math,
  isPlaced = (_fixture?: Fixture) => true, getSelected = () => null,
}) {
  const {
    rotatedHalf, planBox, clampCenter, isFreeCenter, slideUntilContact, measureNeighbors,
    SNAP_X, SNAP_Y, mmToUnitsX, AISLE_HINT, EQUAL_TOLERANCE,
  } = math;

  const planToScreen = (planX, planY, height = .45) => {
    const rect = surface.getBoundingClientRect();
    const point = new THREE.Vector3(
      (planX - 574) / storeData.scale.x,
      height,
      (planY - 749) / storeData.scale.y,
    ).project(camera);
    return {
      x: (point.x + 1) / 2 * rect.width,
      y: (1 - point.y) / 2 * rect.height,
    };
  };

  function buildMeasureLabels(f) {
    const cx = f.x + f.w / 2;
    const cy = f.y + f.d / 2;
    const half = rotatedHalf(f);
    const neighbors = measureNeighbors(f, cx, cy);
    const labels = [];
    const pairs = [['left', 'right'], ['back', 'front']];
    for (const [first, second] of pairs) {
      const a = neighbors[first];
      const b = neighbors[second];
      const equal = a && b && Math.abs(a.gap - b.gap) <= EQUAL_TOLERANCE && a.gap > .005;
      // 同一轴只显示较窄的一侧，避免标签叠在一起；两侧等距时两个都显示并高亮。
      const shown = equal ? [[first, a], [second, b]]
        : [[first, a], [second, b]].filter(([, item]) => item)
          .sort((x, y) => x[1].gap - y[1].gap).slice(0, 1);
      for (const [side, item] of shown) {
        if (!item) continue;
        const horizontal = side === 'left' || side === 'right';
        const sign = side === 'left' || side === 'back' ? -1 : 1;
        const midX = horizontal ? cx + sign * (half.x + item.gap * storeData.scale.x / 2) : cx;
        const midY = horizontal ? cy : cy + sign * (half.y + item.gap * storeData.scale.y / 2);
        const screen = planToScreen(midX, midY);
        const text = item.gap < 1 ? Math.round(item.gap * 1000) + ' mm' : item.gap.toFixed(2) + ' m';
        labels.push({
          x: screen.x, y: screen.y, text,
          tone: equal ? 'equal' : item.gap < AISLE_HINT ? 'narrow' : 'normal',
          side,
        });
      }
    }
    return labels;
  }

  // 落点指示：拖动时把"松手后的吸附位置"画成轮廓。
  // 画中心点会被柜子本身盖住，画轮廓才看得见，也不猜格子。
  // 与选中高亮（橙）和参考线（品红）区分开，落点用青蓝
  const landingMaterial = new THREE.MeshBasicMaterial({
    color: '#0891b2', transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide,
  });
  const landingBar = new THREE.PlaneGeometry(1, 1);
  const landingStrips = Array.from({length: 4}, () => {
    const strip = new THREE.Mesh(landingBar, landingMaterial);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = .045;
    strip.visible = false;
    strip.renderOrder = 9;
    strip.userData.noPick = true;
    scene.add(strip);
    return strip;
  });

  // 复现松手时的落位逻辑：能放就吸附落位，放不下就从"上一处合法位置"贴住障碍停下。
  function predictLanding(f, fallback) {
    const centre = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const point = clampCenter(f, centre.x, centre.y);
    const cx = Math.round(point.x / SNAP_X) * SNAP_X;
    const cy = Math.round(point.y / SNAP_Y) * SNAP_Y;
    if (isFreeCenter(f, cx, cy)) return {x: cx, y: cy, blocked: false};
    const from = fallback && isFreeCenter(f, fallback.x, fallback.y)
      ? fallback
      : {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const stop = slideUntilContact(f, from, {x: cx, y: cy});
    const snapped = {
      x: Math.round(stop.x / SNAP_X) * SNAP_X,
      y: Math.round(stop.y / SNAP_Y) * SNAP_Y,
    };
    const raw = isFreeCenter(f, snapped.x, snapped.y) ? snapped : stop;
    const final = clampCenter(f, raw.x, raw.y);
    return {x: final.x, y: final.y, blocked: true};
  }

  function updateLanding(f, fallback) {
    const predicted = predictLanding(f, fallback);
    const half = rotatedHalf(f);
    const left = (predicted.x - half.x - 574) / storeData.scale.x;
    const right = (predicted.x + half.x - 574) / storeData.scale.x;
    const back = (predicted.y - half.y - 749) / storeData.scale.y;
    const front = (predicted.y + half.y - 749) / storeData.scale.y;
    const width = right - left;
    const depth = front - back;
    const thickness = mmToUnitsX(30) / storeData.scale.x;
    const place = (strip, x, z, sx, sz) => {
      strip.position.x = x; strip.position.z = z;
      strip.scale.set(sx, sz, 1);
      strip.visible = true;
    };
    place(landingStrips[0], left, (back + front) / 2, thickness, depth);
    place(landingStrips[1], right, (back + front) / 2, thickness, depth);
    place(landingStrips[2], (left + right) / 2, back, width, thickness);
    place(landingStrips[3], (left + right) / 2, front, width, thickness);
    landingMaterial.color.set(predicted.blocked ? '#b91c1c' : '#0891b2');
    return predicted;
  }

  function hideLanding() {
    for (const strip of landingStrips) strip.visible = false;
  }

  // 整组拖动时的包围框：四条贴地细条，避免 1px 线在缩略下看不见。
  const groupBoxMaterial = new THREE.MeshBasicMaterial({
    color: '#0f766e', transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide,
  });
  const groupBoxBar = new THREE.PlaneGeometry(1, 1);
  const groupBoxStrips = Array.from({length: 4}, () => {
    const strip = new THREE.Mesh(groupBoxBar, groupBoxMaterial);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = .04;
    strip.visible = false;
    strip.renderOrder = 9;
    strip.userData.noPick = true;
    scene.add(strip);
    return strip;
  });

  function updateGroupBox(members) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const f of members) {
      const box = planBox(f, f.x + f.w / 2, f.y + f.d / 2);
      minX = Math.min(minX, box.minX); maxX = Math.max(maxX, box.maxX);
      minY = Math.min(minY, box.minY); maxY = Math.max(maxY, box.maxY);
    }
    if (!Number.isFinite(minX)) return;
    const thickness = mmToUnitsX(24) / storeData.scale.x;
    const left = (minX - 574) / storeData.scale.x;
    const right = (maxX - 574) / storeData.scale.x;
    const back = (minY - 749) / storeData.scale.y;
    const front = (maxY - 749) / storeData.scale.y;
    const width = right - left;
    const depth = front - back;
    const place = (strip, x, z, sx, sz) => {
      strip.position.x = x; strip.position.z = z;
      strip.scale.set(sx, sz, 1);
      strip.visible = true;
    };
    place(groupBoxStrips[0], left, (back + front) / 2, thickness, depth);
    place(groupBoxStrips[1], right, (back + front) / 2, thickness, depth);
    place(groupBoxStrips[2], (left + right) / 2, back, width, thickness);
    place(groupBoxStrips[3], (left + right) / 2, front, width, thickness);
    void width;
  }

  function hideGroupBox() {
    for (const strip of groupBoxStrips) strip.visible = false;
  }

  // 地面网格：1 m 一张贴图，按门店轮廓铺，只在编辑模式出现，拖动时加深。
  function createGridTexture() {
    const size = 64;                // 64 px = 1 m，接近屏幕像素比，细线不会被 mipmap 抹掉
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const art = canvas.getContext('2d');
    art.clearRect(0, 0, size, size);
    const draw = (offset, width, alpha) => {
      art.strokeStyle = `rgba(15, 60, 45, ${alpha})`;
      art.lineWidth = width;
      art.beginPath();
      art.moveTo(offset + .5, 0);
      art.lineTo(offset + .5, size);
      art.moveTo(0, offset + .5);
      art.lineTo(size, offset + .5);
      art.stroke();
    };
    for (const step of [0.25, 0.5, 0.75]) draw(step * size, 1.6, .38);
    draw(0, 2.8, .7);                // 每米主线
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  function createFloorGrid() {
    const points = storeData.footprint ?? [];
    if (!points.length) return null;
    const shape = new THREE.Shape();
    points.forEach(([x, y], index) => {
      if (index) shape.lineTo(X(x), -Z(y));
      else shape.moveTo(X(x), -Z(y));
    });
    const geometry = new THREE.ShapeGeometry(shape);
    const material = new THREE.MeshBasicMaterial({
      map: createGridTexture(), transparent: true, opacity: .28,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = .006;
    mesh.renderOrder = 1;
    mesh.visible = false;
    mesh.userData.noPick = true;
    scene.add(mesh);
    return mesh;
  }
  const floorGrid = previewComponent ? null : createFloorGrid();

  function setGridMode(mode) {
    if (!floorGrid) return;
    if (mode === 'off') {
      floorGrid.visible = false;
      return;
    }
    floorGrid.visible = true;
    floorGrid.material.opacity = mode === 'drag' ? .62 : .28;
  }

  // 对齐参考线：拖动时把构件的边/中线与相邻构件、墙线对齐并磁吸。
  // 用贴地的细长面片而不是 1px 线，任何缩放下都看得清。
  const GUIDE_COLOR = '#d946ef';
  const guideMaterial = new THREE.MeshBasicMaterial({
    color: GUIDE_COLOR, transparent: true, opacity: .78, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
  });
  const guidePlane = new THREE.PlaneGeometry(1, 1);
  const guideVertical = new THREE.Mesh(guidePlane, guideMaterial);
  const guideHorizontal = new THREE.Mesh(guidePlane, guideMaterial);
  for (const strip of [guideVertical, guideHorizontal]) {
    strip.rotation.x = -Math.PI / 2;
    strip.renderOrder = 8;
    strip.visible = false;
    strip.frustumCulled = false;
    scene.add(strip);
  }
  // 20 mm：约 1.4 px（overview），够看清又不至于像一根粗条压住画面
  const GUIDE_WIDTH = mmToUnitsX(20) / storeData.scale.x;
  const GUIDE_DEPTH = (1982 - (-484)) / storeData.scale.y;
  const GUIDE_SPAN = (1058 - 90) / storeData.scale.x;
  const GUIDE_CENTER_Z = 749 / storeData.scale.y - 749 / storeData.scale.y;
  const GUIDE_CENTER_X = 574 / storeData.scale.x - 574 / storeData.scale.x;

  // 候选线带类型：边线只跟边线对齐、中心线只跟中心线对齐。
  // 混着对齐（比如把中心吸到邻居边线上）会让构件一次跳半个身位，
  // 手感和结果都不可预期，实测最大跳 116 mm。
  function guideCandidates() {
    const xs = [{value: 90, center: false}, {value: 1058, center: false}];
    const ys = [{value: -484, center: false}, {value: 1982, center: false}];
    for (const other of storeData.fixtures) {
      if (other.removed || !isPlaced(other) || other === getSelected()) continue;
      const half = rotatedHalf(other);
      const cx = other.x + other.w / 2;
      const cy = other.y + other.d / 2;
      xs.push({value: cx - half.x, center: false}, {value: cx, center: true}, {value: cx + half.x, center: false});
      ys.push({value: cy - half.y, center: false}, {value: cy, center: true}, {value: cy + half.y, center: false});
    }
    return {xs, ys};
  }

  // 吸附滞回：已经吸住的线在 1.35 倍阈值内保持不动，避免两条线之间来回抖。
  let holdX = null;
  let holdY = null;
  function bestLine(edges, lines, hold, threshold) {
    let best = null;
    for (const edge of edges) {
      for (const line of lines) {
        if (edge.center !== line.center) continue;
        const distance = Math.abs(edge.value - line.value);
        const sticky = hold !== null && line.value === hold;
        if (distance > (sticky ? threshold * 1.35 : threshold)) continue;
        const score = distance - (sticky ? threshold * .35 : 0);
        if (!best || score < best.score) {
          best = {delta: line.value - edge.value, line: line.value, score};
        }
      }
    }
    return best;
  }

  function alignToGuides(f, cx, cy, threshold) {
    const half = rotatedHalf(f);
    const {xs, ys} = guideCandidates();
    const bestX = bestLine([
      {value: cx - half.x, center: false}, {value: cx, center: true}, {value: cx + half.x, center: false},
    ], xs, holdX, threshold);
    const bestY = bestLine([
      {value: cy - half.y, center: false}, {value: cy, center: true}, {value: cy + half.y, center: false},
    ], ys, holdY, threshold);
    return {
      cx: cx + (bestX?.delta ?? 0),
      cy: cy + (bestY?.delta ?? 0),
      guideX: bestX?.line,
      guideY: bestY?.line,
    };
  }

  function drawGuides(guideX?: number, guideY?: number) {
    holdX = guideX ?? null;
    holdY = guideY ?? null;
    guideVertical.visible = guideX !== undefined;
    guideHorizontal.visible = guideY !== undefined;
    if (guideX !== undefined) {
      guideVertical.position.set((guideX - 574) / storeData.scale.x, .09, GUIDE_CENTER_Z);
      guideVertical.scale.set(GUIDE_WIDTH, GUIDE_DEPTH, 1);
    }
    if (guideY !== undefined) {
      guideHorizontal.position.set(GUIDE_CENTER_X, .09, (guideY - 749) / storeData.scale.y);
      guideHorizontal.scale.set(GUIDE_SPAN, GUIDE_WIDTH, 1);
    }
  }

  return {
    alignToGuides, drawGuides, setGridMode, floorGrid, guideVertical, guideHorizontal, landingStrips, landingMaterial,
    predictLanding, updateLanding, hideLanding,
    updateGroupBox, hideGroupBox, buildMeasureLabels, planToScreen,
  };
}
