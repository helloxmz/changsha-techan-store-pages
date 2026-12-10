// 对齐、等距分布与数值定位：只读 selection，不持有状态。
// moveGroupBy（整组二分位移）留在场景，因为它同时服务多选拖动。
// 所有落位都经 setFixtureCenter / placeFixtureRaw，因此碰撞与越界规则仍由场景统一裁决。
export function createAlignActions({
  THREE, controls, storeData, fixtureGroups, selection, edit, summarize, fixtureSnapshot,
  pushHistory, publishFixtures, requestDraw, setFixtureCenter, setSelectionTint, updateSelection,
  placeFixtureRaw, isFreeCenter, planBox, rotatedHalf, toWorld, getLastBlocker, moveGroupBy, WALL,
}) {
  function distributeSelection(axis) {
    const members = [...selection].filter(f => fixtureGroups.has(f) && !f.removed);
    if (members.length < 3) {
      controls.update({message: '至少选 3 件才能等距分布。'});
      return false;
    }
    const horizontal = axis !== 'y';
    const size = f => horizontal ? rotatedHalf(f).x * 2 : rotatedHalf(f).y * 2;
    const center = f => horizontal ? f.x + f.w / 2 : f.y + f.d / 2;
    const sorted = [...members].sort((a, b) => center(a) - center(b));
    const first = sorted[0];
    const last = sorted.at(-1);
    const span = center(last) - center(first);
    const totalSize = sorted.slice(1, -1).reduce((sum, f) => sum + size(f), 0);
    const gap = (span - size(first) / 2 - size(last) / 2 - totalSize) / (sorted.length - 1);
    if (gap < 0) {
      controls.update({message: '空间不够，放不下等距排列。'});
      return false;
    }
    const before = fixtureSnapshot();
    let cursor = center(first) + size(first) / 2 + gap;
    const targets = [];
    for (const f of sorted.slice(1, -1)) {
      targets.push([f, cursor + size(f) / 2]);
      cursor += size(f) + gap;
    }
    // 全部目标位置都合法才应用，否则整组不动。
    const group = new Set(members);
    for (const [f, target] of targets) {
      const cx = horizontal ? target : f.x + f.w / 2;
      const cy = horizontal ? f.y + f.d / 2 : target;
      if (!isFreeCenter(f, cx, cy, group)) {
        controls.update({message: '等距排列会和别的构件重叠，已放弃。'});
        return false;
      }
    }
    for (const [f, target] of targets) {
      const cx = horizontal ? target : f.x + f.w / 2;
      const cy = horizontal ? f.y + f.d / 2 : target;
      placeFixtureRaw(f, cx, cy);
    }
    pushHistory(before);
    publishFixtures();
    updateSelection();
    controls.update({message: `已按${horizontal ? '水平' : '垂直'}等距排列 ${members.length} 件。`});
    requestDraw();
    return true;
  };

  // 一键贴墙对齐：左/右/入口/后墙，或沿左右墙居中。
  function alignFixtureTo(id, edge) {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const half = rotatedHalf(f);
    const before = fixtureSnapshot();
    const previous = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const targets = {
      left: {x: WALL.left + half.x, y: previous.y},
      right: {x: WALL.right - half.x, y: previous.y},
      front: {x: previous.x, y: WALL.front - half.y},
      back: {x: previous.x, y: WALL.back + half.y},
      center: {x: (WALL.left + WALL.right) / 2, y: previous.y},
      middle: {x: previous.x, y: (WALL.back + WALL.front) / 2},
    };
    const target = targets[edge];
    if (!target) return false;
    if (!setFixtureCenter(f, target.x, target.y)) {
      const blockedBy = getLastBlocker();
      setFixtureCenter(f, previous.x, previous.y);
      setSelectionTint(true);
      controls.update({message: blockedBy
        ? `对齐后会和「${blockedBy.name}」重叠，已保持原位。`
        : '对齐后超出店内范围，已保持原位。'});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f), message: '已对齐。'});
    requestDraw();
    return true;
  };

  // 整组位移：二分出"全组都合法"的最大比例后应用。
  function alignSelection(edge) {
    const members = [...selection].filter(f => fixtureGroups.has(f) && !f.removed);
    if (!members.length) return false;
    const before = fixtureSnapshot();
    if (members.length === 1) return alignFixtureTo(members[0].id, edge);
    const boxes = members.map(f => planBox(f, f.x + f.w / 2, f.y + f.d / 2));
    const bounds = {
      minX: Math.min(...boxes.map(b => b.minX)),
      maxX: Math.max(...boxes.map(b => b.maxX)),
      minY: Math.min(...boxes.map(b => b.minY)),
      maxY: Math.max(...boxes.map(b => b.maxY)),
    };
    let applied = 1;
    if (edge === 'left' || edge === 'right' || edge === 'center') {
      const wallWidth = WALL.right - WALL.left;
      const targetMin = edge === 'left' ? WALL.left
        : edge === 'right' ? WALL.right - (bounds.maxX - bounds.minX)
          : WALL.left + wallWidth / 2 - (bounds.maxX - bounds.minX) / 2;
      applied = moveGroupBy(members, targetMin - bounds.minX, 0);
    } else if (edge === 'front' || edge === 'back' || edge === 'middle') {
      const wallDepth = WALL.front - WALL.back;
      const targetMin = edge === 'front' ? WALL.front - (bounds.maxY - bounds.minY)
        : edge === 'back' ? WALL.back
          : WALL.back + wallDepth / 2 - (bounds.maxY - bounds.minY) / 2;
      applied = moveGroupBy(members, 0, targetMin - bounds.minY);
    } else if (edge === 'edge-left' || edge === 'edge-right' || edge === 'edge-front' || edge === 'edge-back') {
      // 组内对齐：把每个构件的对应边对齐到组的包围盒边。
      for (const f of members) {
        const box = planBox(f, f.x + f.w / 2, f.y + f.d / 2);
        const dx = edge === 'edge-left' ? bounds.minX - box.minX : edge === 'edge-right' ? bounds.maxX - box.maxX : 0;
        const dy = edge === 'edge-front' ? bounds.maxY - box.maxY : edge === 'edge-back' ? bounds.minY - box.minY : 0;
        if (dx || dy) setFixtureCenter(f, f.x + f.w / 2 + dx, f.y + f.d / 2 + dy);
      }
    } else {
      return false;
    }
    if (applied <= 0) {
      for (const item of before) {
        const f = storeData.fixtures.find(x => x.id === item.id);
        const group = f && fixtureGroups.get(f);
        if (!f || !group) continue;
        f.x = item.x; f.y = item.y;
        group.position.copy(toWorld(f.x + f.w / 2, f.y + f.d / 2));
      }
      controls.update({message: '那里放不下这一组，位置没变。'});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(edit.selected), message: `已对齐 ${members.length} 件。`});
    updateSelection();
    requestDraw();
    return true;
  };

  // 任意角度旋转（含碰撞回退），供面板角度输入与 [ ] 微调使用。
  function setFixtureAngle(id, degrees) {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const target = ((Math.round(Number(degrees)) % 360) + 360) % 360;
    if (!Number.isFinite(target) || target === (Number(f.rot) || 0)) return true;
    const before = fixtureSnapshot();
    const previous = Number(f.rot) || 0;
    f.rot = target;
    group.rotation.y = THREE.MathUtils.degToRad(target);
    if (!setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2)) {
      const blockedBy = getLastBlocker();
      f.rot = previous;
      group.rotation.y = THREE.MathUtils.degToRad(previous);
      setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2);
      controls.update({message: blockedBy
        ? `转到 ${target}° 会和「${blockedBy.name}」重叠。`
        : `转到 ${target}° 会超出店内。`});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f), message: ''});
    requestDraw();
    return true;
  };

  // 面板数值定位：距左墙、距入口（米）。
  function setFixtureWalls(id, walls) {
    const f = storeData.fixtures.find(item => item.id === id);
    if (!f || !fixtureGroups.has(f)) return false;
    const before = fixtureSnapshot();
    const previous = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const left = Number(walls.left);
    const front = Number(walls.front);
    if (!Number.isFinite(left) || !Number.isFinite(front)) return false;
    const cx = WALL.left + left * storeData.scale.x;
    const cy = WALL.front - front * storeData.scale.y;
    const ok = setFixtureCenter(f, cx, cy);
    if (!ok) {
      const blockedBy = getLastBlocker();
      setFixtureCenter(f, previous.x, previous.y);
      setSelectionTint(true);
      controls.update({message: blockedBy
        ? `那个位置会被「${blockedBy.name}」占用。`
        : '那个位置已经贴到墙外了。'});
      requestDraw();
      return false;
    }
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f), message: ''});
    requestDraw();
    return true;
  };

  // 面板直接设定朝向（0/90/180/270）。
  function setFixtureRotation(id, degrees) {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const target = ((Math.round(Number(degrees) / 90) * 90) % 360 + 360) % 360;
    if (target === (Number(f.rot) || 0)) return true;
    const before = fixtureSnapshot();
    const previous = Number(f.rot) || 0;
    f.rot = target;
    group.rotation.y = THREE.MathUtils.degToRad(target);
    if (!setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2)) {
      f.rot = previous;
      group.rotation.y = THREE.MathUtils.degToRad(previous);
      setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2);
      controls.update({message: `旋转会和「${getLastBlocker()?.name ?? '相邻柜体'}」重叠。`});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f)});
    requestDraw();
    return true;
  };

  return {
    distributeSelection, alignFixtureTo, alignSelection, setFixtureAngle, setFixtureWalls, setFixtureRotation,
  };
}
