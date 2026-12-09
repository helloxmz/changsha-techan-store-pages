// 门店构件的拾取、选中、高亮与悬停派发。
// 选择集、悬停件与高亮缓存归本模块所有；几何与材质状态仍由场景注入，
// 命中规则（可见性、noPick、就近退化）沿用原来的 raycast 逻辑。
import type {Fixture} from '../../../types';

type FixtureHooks = {onHover?: (hovered: boolean) => void; onSelect?: (selected: boolean) => void};

export function createSelection({
  THREE, camera, surface, fixtureGroups, meshToFixture, materialOwners, markerByFixture,
  selectionHelper, selectionBox, markerFill, markerLine,
  summarize, selectionGap, requestDraw, controls, edit,
}) {
  const editorRay = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundHit = new THREE.Vector3();

  function setSelectionTint(valid) {
    const color = valid ? '#c8551f' : '#a4161a';
    selectionHelper.material.color.set(color);
    markerFill.color.set(color);
    markerLine.color.set(color);
  }

  // 多选：selection 是集合，edit.selected 是"主选件"（面板与包围盒用）。
  const selection = new Set<Fixture>();
  let highlighted = [];
  let highlightKey = '';
  function applyHighlight() {
    const key = [...selection].map(f => f.id).sort().join(',');
    if (key === highlightKey) return;
    highlightKey = key;
    for (const entry of highlighted) {
      const {material, emissive, intensity} = entry.highlight;
      if (emissive) material.emissive.copy(emissive);
      else material.emissive?.set(0x000000);
      material.emissiveIntensity = intensity ?? 1;
    }
    highlighted = [];
    for (const fixture of selection) {
      fixtureGroups.get(fixture)?.traverse(item => {
        const entry = item.userData.highlight;
        if (!entry) return;
        // 跨构件共享的材质不染色，否则会连带点亮别的柜子。
        if ((materialOwners.get(entry.material)?.size ?? 0) > 1) return;
        entry.material.emissive?.set('#c8551f');
        entry.material.emissiveIntensity = selection.size > 1 ? .22 : .32;
        highlighted.push({highlight: entry});
      });
    }
  }

  function updateSelection() {
    applyHighlight();
    for (const [item, marker] of markerByFixture) marker.visible = selection.has(item);
    const group = edit.selected && fixtureGroups.get(edit.selected);
    if (!group) {
      selectionHelper.visible = false;
      return;
    }
    selectionBox.setFromObject(group);
    selectionHelper.visible = true;
  }

  function selectFixture(f, additive = false) {
    const previous = new Set(selection);
    setHover(null);
    if (!f) selection.clear();
    else if (additive) {
      if (selection.has(f)) selection.delete(f);
      else selection.add(f);
    } else {
      selection.clear();
      selection.add(f);
    }
    edit.selected = f && selection.has(f) ? f : (selection.size ? [...selection].at(-1) : null);
    // 派发选中变化：离开的柜体收到 false，进入的收到 true。
    for (const item of previous) if (!selection.has(item)) notifyFixture(item, 'onSelect', false);
    for (const item of selection) if (!previous.has(item)) notifyFixture(item, 'onSelect', true);
    if (edit.selected) setSelectionTint(true);
    controls.update({
      selectedFixture: edit.selected ? summarize(edit.selected) : null,
      selectedCount: selection.size,
      selectedIds: [...selection].map(item => item.id),
      selectionGap: selectionGap(),
    });
    updateSelection();
    requestDraw();
  }

  function resetHighlight() {
    highlightKey = '';
  }

  function pointerToNdc(clientX, clientY) {
    const rect = surface.getBoundingClientRect();
    return new THREE.Vector2(
      (clientX - rect.left) / rect.width * 2 - 1,
      1 - (clientY - rect.top) / rect.height * 2,
    );
  }

  function groundPoint(clientX, clientY) {
    editorRay.setFromCamera(pointerToNdc(clientX, clientY), camera);
    return editorRay.ray.intersectPlane(groundPlane, groundHit) ? groundHit.clone() : null;
  }

  function pickFixture(clientX, clientY) {
    const targets = [];
    for (const [fixtureItem, group] of fixtureGroups) {
      if (fixtureItem.removed || !group.visible) continue;
      group.traverseVisible(item => { if (item.isMesh && !item.userData.noPick) targets.push(item); });
    }
    editorRay.setFromCamera(pointerToNdc(clientX, clientY), camera);
    const hit = editorRay.intersectObjects(targets, false)[0];
    if (hit) return meshToFixture.get(hit.object) ?? null;
    // 细长构件（挂腊肉架、接油槽）很难点到，退化成按屏幕距离就近拾取。
    const rect = surface.getBoundingClientRect();
    let best = null;
    let bestDistance = 18;
    for (const [fixtureItem, group] of fixtureGroups) {
      if (fixtureItem.removed || !group.visible) continue;
      const point = group.position.clone().project(camera);
      if (Math.abs(point.z) > 1) continue;
      const dx = (point.x + 1) / 2 * rect.width + rect.left - clientX;
      const dy = (1 - point.y) / 2 * rect.height + rect.top - clientY;
      const distance = Math.hypot(dx, dy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = fixtureItem;
      }
    }
    return best;
  }


  let hoveredFixture = null;
  // 按柜体的交互订阅：柜体组件注册自己的回调，场景在悬停/选中时派发。
  // 这样每加一个柜体的独立交互，只改组件，不必碰中央状态机。
  type FixtureHooks = {onHover?: (hovered: boolean) => void; onSelect?: (selected: boolean) => void};
  const fixtureHooks = new Map<Fixture, Set<FixtureHooks>>();
  function notifyFixture(fixture: Fixture | null, event: keyof FixtureHooks, value: boolean) {
    if (!fixture) return;
    for (const hooks of fixtureHooks.get(fixture) ?? []) hooks[event]?.(value);
  }
  function subscribeFixture(fixture: Fixture, hooks: FixtureHooks) {
    const set = fixtureHooks.get(fixture) ?? new Set<FixtureHooks>();
    set.add(hooks);
    fixtureHooks.set(fixture, set);
    return () => {
      set.delete(hooks);
      if (!set.size) fixtureHooks.delete(fixture);
    };
  }

  function setHover(fixture) {
    if (hoveredFixture === fixture) return;
    notifyFixture(hoveredFixture, 'onHover', false);
    notifyFixture(fixture, 'onHover', true);
    const restore = target => {
      if (!target || target === edit.selected) return;
      fixtureGroups.get(target)?.traverse(item => {
        const entry = item.userData.highlight;
        if (!entry) return;
        if ((materialOwners.get(entry.material)?.size ?? 0) > 1) return;
        if (entry.emissive) entry.material.emissive.copy(entry.emissive);
        else entry.material.emissive?.set(0x000000);
        entry.material.emissiveIntensity = entry.intensity ?? 1;
      });
    };
    restore(hoveredFixture);
    hoveredFixture = fixture;
    if (fixture && fixture !== edit.selected) {
      fixtureGroups.get(fixture)?.traverse(item => {
        const entry = item.userData.highlight;
        if (!entry) return;
        if ((materialOwners.get(entry.material)?.size ?? 0) > 1) return;
        entry.material.emissive?.set('#c8551f');
        entry.material.emissiveIntensity = .14;
      });
      requestDraw();
    }
  }

  const getHovered = () => hoveredFixture;

  return {
    selection, setSelectionTint, updateSelection, selectFixture, applyHighlight, resetHighlight,
    setHover, getHovered, notifyFixture, subscribeFixture, pickFixture, groundPoint, pointerToNdc,
  };
}
