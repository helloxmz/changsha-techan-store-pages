// 指针、拖动状态机、键盘快捷键与缩放。
// 相机标量（角度/仰角/视野/焦点）通过 view 访问器读写，真正的 let 仍在场景里，
// 因此 draw() / setView() / saveSettings() 不用改；本模块只持拖动与手势的瞬时状态。
import type {Fixture} from '../../../types';

export function createPointerController({
  THREE, surface, camera, host, tip, view, panOffset,
  edit, controls, storeData, previewComponent, storePreview,
  requestDraw, saveSettings, pickFixture, setHover, setSelectionTint, updateSelection,
  selectFixture, publishFixtures, pushHistory, fixtureSnapshot, moveGroupBy,
  summarize, selection, setGridMode, updateLanding, hideLanding,
  updateGroupBox, hideGroupBox, drawGuides, predictLanding, buildMeasureLabels,
  groundPoint, toPlanX, toPlanY, isFreeCenter, placeFixtureRaw, alignToGuides, setFixtureCenter,
  getLastBlocker, SNAP_X, SNAP_Y, NUDGE_X, NUDGE_Y, NUDGE_FINE_X, NUDGE_FINE_Y,
  mmToUnitsX, mmToUnitsY, picking,
}) {
  const panAxis = new THREE.Vector3();
  let drag;
  let dragFixture;
  let hoverAt = 0;
  let tipTimer = 0;
  let wheelIdleTimer = 0;

  // 触屏：双指缩放 + 平移。指针事件统一处理，指针捕获阶段先拦下来。
  const touches = new Map();
  let pinch = null;
  const pinchMid = () => {
    const [a, b] = [...touches.values()];
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      mid: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2},
    };
  };
  surface.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (touches.size === 2) {
      const state2 = pinchMid();
      pinch = {distance: Math.max(state2.distance, 1), mid: state2.mid, span: view.span};
      dragFixture = null;
      drag = null;
      tip.hidden = true;
    }
  }, true);
  surface.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch' || !touches.has(event.pointerId)) return;
    touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (!pinch || touches.size < 2) return;
    const state2 = pinchMid();
    view.span = THREE.MathUtils.clamp(pinch.span * (pinch.distance / Math.max(state2.distance, 1)), 2.8, 21);
    const metersPerPixel = view.span / host.clientHeight;
    const dx = state2.mid.x - pinch.mid.x;
    const dy = state2.mid.y - pinch.mid.y;
    panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld, 0), -dx * metersPerPixel);
    panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld, 1), dy * metersPerPixel);
    pinch.mid = state2.mid;
    requestDraw();
  }, true);
  const endTouch = event => {
    if (event.pointerType !== 'touch') return;
    touches.delete(event.pointerId);
    if (touches.size < 2) pinch = null;
  };
  surface.addEventListener('pointerup', endTouch, true);
  surface.addEventListener('pointercancel', endTouch, true);
  // 右键用于转视角，屏蔽画布右键菜单。
  surface.addEventListener('contextmenu', event => event.preventDefault());
  surface.addEventListener('pointerdown',event=>{
    if (pinch || drag || dragFixture) return;
    const button = event.button;
    if (![0, 1, 2].includes(button)) return;
    // 编辑模式：构件上左键拖动=移动（Shift 为多选）；空白处左键拖动=转视角；Shift/中键拖空白=平移。
    if (button === 0 && edit.active) {
      const picked = pickFixture(event.clientX, event.clientY);
      if (picked) {
        // Shift 点选多选；已多选时点中组内构件保持整组。
        if (event.shiftKey) selectFixture(picked, true);
        else if (!selection.has(picked) || selection.size === 1) selectFixture(picked);
        setHover(null);
        const point = groundPoint(event.clientX, event.clientY);
        const members = [...selection];
        const origins = new Map(members.map(item => [item, {
          x: item.x + item.w / 2, y: item.y + item.d / 2,
        }]));
        dragFixture = {
          id: event.pointerId, fixture: picked, x: event.clientX, y: event.clientY,
          moved: false, panelAt: 0, before: fixtureSnapshot(),
          members, origins, set: new Set<Fixture>(members),
          startPlan: point ? {x: toPlanX(point.x), y: toPlanY(point.z)} : {x: 0, y: 0},
          origin: {x: picked.x + picked.w / 2, y: picked.y + picked.d / 2},
          lastValid: {x: picked.x + picked.w / 2, y: picked.y + picked.d / 2},
        };
        surface.style.cursor = 'grabbing';
        setGridMode('drag');
        dragFixture.landing = updateLanding(picked, dragFixture.lastValid);   // 按下即标出落点
        surface.setPointerCapture(event.pointerId);
        return;
      }
      // 空白处：不拦，继续走下面的相机拖动；松手没移动才取消选择。
    }
    const panMode = Boolean(controls.getSnapshot().pan) || event.shiftKey || button === 1;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,pan:panMode};
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove',event=>{
    if (pinch) return;
    if (dragFixture?.id === event.pointerId) {
      const dx = event.clientX - dragFixture.x;
      const dy = event.clientY - dragFixture.y;
      if (!dragFixture.moved && Math.hypot(dx, dy) < 3) return;
      dragFixture.moved = true;
      const point = groundPoint(event.clientX, event.clientY);
      if (point) {
        const fixture = dragFixture.fixture;
        const threshold = 8 * (view.span / host.clientHeight) * storeData.scale.x;
        const planX = toPlanX(point.x);
        const planY = toPlanY(point.z);

        // 多选：整组按同一位移移动，二分出"全组都放得下"的最大比例。
        if (dragFixture.members.length > 1) {
          const delta = {x: planX - dragFixture.startPlan.x, y: planY - dragFixture.startPlan.y};
          const group = dragFixture.set;
          const fits = t => dragFixture.members.every(f => {
            const o = dragFixture.origins.get(f);
            return isFreeCenter(f, o.x + delta.x * t, o.y + delta.y * t, group);
          });
          let low = 0;
          let high = 1;
          if (fits(1)) low = 1;
          else {
            for (let i = 0; i < 14; i++) {
              const mid = (low + high) / 2;
              if (fits(mid)) low = mid;
              else high = mid;
            }
          }
          for (const f of dragFixture.members) {
            const o = dragFixture.origins.get(f);
            placeFixtureRaw(f, o.x + delta.x * low, o.y + delta.y * low);
          }
          updateSelection();
          updateGroupBox(dragFixture.members);
          setSelectionTint(low > 0 || delta.x === 0 && delta.y === 0);
          drawGuides();
          const now = performance.now();
          if (now - dragFixture.panelAt > 120) {
            dragFixture.panelAt = now;
            controls.update({selectedFixture: summarize(fixture)});
          }
          tip.textContent = `已选 ${dragFixture.members.length} 件 · 拖动整组移动`;
          tip.hidden = false;
          requestDraw();
          return;
        }

        // 单选：跟手移动，同时吸附到相邻构件与墙线的边/中线；松手再对齐网格。
        // 保持"按下点与构件中心的差值"，避免大柜体跳到光标下。
        let cx = planX + (dragFixture.origin.x - dragFixture.startPlan.x);
        let cy = planY + (dragFixture.origin.y - dragFixture.startPlan.y);
        const aligned = alignToGuides(fixture, cx, cy, threshold);
        cx = aligned.cx;
        cy = aligned.cy;
        drawGuides(aligned.guideX, aligned.guideY);
        const valid = setFixtureCenter(fixture, cx, cy);
        if (valid) dragFixture.lastValid = {x: cx, y: cy};
        dragFixture.landing = updateLanding(fixture, dragFixture.lastValid);
        // 面板数字节流刷新，避免每帧重渲染侧栏。
        const now = performance.now();
        if (now - dragFixture.panelAt > 100) {
          dragFixture.panelAt = now;
          controls.update({selectedFixture: summarize(fixture), dragMeasure: buildMeasureLabels(fixture)});
        }
        const live = summarize(fixture);
        const hint = getLastBlocker()
          ? ` · 与「${getLastBlocker().name}」重叠，松手会退回上一处空位`
          : valid ? '' : ' · 超出店内范围，松手会贴回墙边';
        tip.textContent = `${fixture.name} · 距左墙 ${live.left.toFixed(2)} m · 距入口 ${live.front.toFixed(2)} m${hint}`;
        tip.hidden = false;
        requestDraw();
      }
      return;
    }
    if (drag?.id!==event.pointerId) {
      // 编辑模式下悬停在构件上给抓手光标，方便判断能不能拖。
      if (edit.active && !drag) {
        const now = performance.now();
        if (now - hoverAt > 100) {
          hoverAt = now;
          const picked = pickFixture(event.clientX, event.clientY);
          surface.style.cursor = picked ? 'grab' : 'default';
          setHover(picked);
        }
      }
      return;
    }
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<4) return;
    if (drag.pan || event.shiftKey) {
      const metersPerPixel=view.span/host.clientHeight;
      panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld,0),-dx*metersPerPixel);
      panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld,1),dy*metersPerPixel);
    } else {
      view.angle-=dx*.009;
      view.elevation=THREE.MathUtils.clamp(view.elevation+dy*.009,-.22,Math.PI/2-.002);
    }
    Object.assign(drag,{x:event.clientX,y:event.clientY,moved:true});
    tip.hidden=true;
    requestDraw();
  });
  surface.addEventListener('pointerup',event=>{
    if (dragFixture?.id === event.pointerId) {
      const {moved, fixture, before: historyBefore, origin, lastValid, members, set, origins, landing: landingTarget} = dragFixture;
      dragFixture = null;
      surface.style.cursor = '';
      setGridMode(edit.active ? 'idle' : 'off');
      hideLanding();
      hideGroupBox();
      drawGuides();
      tip.hidden = true;
      controls.update({dragMeasure: []});
      if (moved && members.length > 1) {
        // 整组落位：逐个吸附网格，任一件放不下就整组保持当前（已是最远合法位置）。
        // 整组保持形状：用主选件算出一次吸附位移，整组一起搬。
        const anchorNow = {x: fixture.x + fixture.w / 2, y: fixture.y + fixture.d / 2};
        const snapOffset = {
          x: Math.round(anchorNow.x / SNAP_X) * SNAP_X - anchorNow.x,
          y: Math.round(anchorNow.y / SNAP_Y) * SNAP_Y - anchorNow.y,
        };
        const fitsSnap = members.every(f => isFreeCenter(
          f, f.x + f.w / 2 + snapOffset.x, f.y + f.d / 2 + snapOffset.y, set,
        ));
        if (fitsSnap && (Math.abs(snapOffset.x) > 1e-6 || Math.abs(snapOffset.y) > 1e-6)) {
          for (const f of members) {
            placeFixtureRaw(f, f.x + f.w / 2 + snapOffset.x, f.y + f.d / 2 + snapOffset.y);
          }
        }
        const movedGroup = members.some(f => {
          const o = origins.get(f);
          return o && (Math.abs(f.x + f.w / 2 - o.x) > mmToUnitsX(5)
            || Math.abs(f.y + f.d / 2 - o.y) > mmToUnitsY(5));
        });
        if (movedGroup) pushHistory(historyBefore);
        publishFixtures();
        controls.update({message: movedGroup ? `已移动 ${members.length} 件。` : ''});
        setSelectionTint(true);
        requestDraw();
        return;
      }
      if (moved) {
        // 直接用拖动中显示的落点，保证"所见即所得"，不再二次计算。
        const target = landingTarget ?? predictLanding(fixture, lastValid);
        placeFixtureRaw(fixture, target.x, target.y);
        if (target.blocked) {
          controls.update({message: getLastBlocker()
            ? `会和「${getLastBlocker().name}」重叠，已贴住停下。`
            : '已贴住障碍停下。'});
        } else {
          controls.update({message: ''});
        }
        setSelectionTint(true);
        // 位置真的变了才记一步撤销，回退到原位的拖动不占历史。
        const moved2 = Math.abs(fixture.x + fixture.w / 2 - origin.x) > mmToUnitsX(5)
          || Math.abs(fixture.y + fixture.d / 2 - origin.y) > mmToUnitsY(5);
        if (moved2) pushHistory(historyBefore);
        publishFixtures();
        requestDraw();
        // 落位后在提示条回显一次，避免"拖完不知道放哪了"。
        const placed = summarize(fixture);
        tip.textContent = `${fixture.name} 已落位 · 距左墙 ${placed.left.toFixed(2)} m · 距入口 ${placed.front.toFixed(2)} m`;
        tip.hidden = false;
        clearTimeout(tipTimer);
        tipTimer = setTimeout(() => { tip.hidden = true; }, 1800);
      }
      // 单击构件（未拖动）保持选中；取消选择交给"点空白"的相机分支。
      return;
    }
    if (drag?.id!==event.pointerId) return;
    if (!drag.moved && !previewComponent && edit.active) {
      selectFixture(null);
    } else if (!drag.moved && !previewComponent) {
      const rect=surface.getBoundingClientRect();
      const cursor=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
      const ray=new THREE.Raycaster();
      ray.setFromCamera(cursor,camera);
      const hit=ray.intersectObjects(picking.filter(item=>item.parent.visible),false)[0];
      tip.textContent=hit?.object.userData.info ?? '';
      tip.hidden=!hit;
    }
    endDrag(event);
  });
  function endDrag(event) {
    if (dragFixture?.id === event.pointerId) dragFixture = null;
    if (drag?.id!==event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) {
      saveSettings();
      requestDraw();
    }
  }
  // 快捷键：Ctrl/Cmd+Z 撤销，Shift+Z 或 Y 重做；方向键 5 cm、Shift 1 cm；Esc 取消；Delete 移出。
  let nudgeHistoryAt = 0;
  addEventListener('keydown', event => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) return;
    const meta = event.metaKey || event.ctrlKey;
    if (meta && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) controls.actions.redo();
      else controls.actions.undo();
      return;
    }
    if (meta && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      controls.actions.redo();
      return;
    }
    if (meta && event.key.toLowerCase() === 'd') {
      if (!edit.active || !edit.selected) return;
      event.preventDefault();
      controls.actions.duplicateFixture(edit.selected.id);
      return;
    }
    if (!meta && (event.key === 'f' || event.key === 'F') && edit.active && edit.selected) {
      event.preventDefault();
      controls.actions.focusFixture(edit.selected.id);
      return;
    }
    if (!edit.active || !edit.selected) return;
    const stepX = event.shiftKey ? NUDGE_FINE_X : NUDGE_X;
    const stepY = event.shiftKey ? NUDGE_FINE_Y : NUDGE_Y;
    const moves = {
      ArrowLeft: [-stepX, 0], ArrowRight: [stepX, 0],
      ArrowUp: [0, -stepY], ArrowDown: [0, stepY],
    };
    if (moves[event.key]) {
      event.preventDefault();
      const f = edit.selected;
      const [dx, dy] = moves[event.key];
      const now = performance.now();
      // 多选时整组微调，保持相对关系。
      if (selection.size > 1) {
        if (now - nudgeHistoryAt > 600) {
          pushHistory();
          nudgeHistoryAt = now;
        }
        const applied = moveGroupBy([...selection], dx, dy);
        if (!applied) {
          controls.update({message: '这个方向放不下整组。'});
          requestDraw();
          return;
        }
        setSelectionTint(true);
        publishFixtures();
        controls.update({selectedFixture: summarize(f), message: ''});
        requestDraw();
        return;
      }
      if (now - nudgeHistoryAt > 600) {
        pushHistory();
        nudgeHistoryAt = now;
      }
      const previous = {x: f.x + f.w / 2, y: f.y + f.d / 2};
      const ok = setFixtureCenter(f, previous.x + dx, previous.y + dy);
      if (!ok) {
        const blockedBy = getLastBlocker();
        setFixtureCenter(f, previous.x, previous.y);
        setSelectionTint(true);
        controls.update({message: blockedBy
          ? `「${blockedBy.name}」挡住了这个方向。`
          : '已经贴到墙边，这个方向放不下。'});
        requestDraw();
        return;
      }
      controls.update({selectedFixture: summarize(f), message: ''});
      publishFixtures();
      requestDraw();
      return;
    }
    if (event.key === 'Escape') {
      // 拖动中先取消这次拖动（回到起点），再按一次才取消选择。
      if (dragFixture) {
        const {fixture, before: historyBefore, moved} = dragFixture;
        dragFixture = null;
        surface.style.cursor = '';
        setGridMode(edit.active ? 'idle' : 'off');
        hideLanding();
        hideGroupBox();
        drawGuides();
        tip.hidden = true;
        controls.update({dragMeasure: []});
        const saved = historyBefore.find(item => item.id === fixture.id);
        if (saved) placeFixtureRaw(fixture, saved.x + fixture.w / 2, saved.y + fixture.d / 2);
        setSelectionTint(true);
        publishFixtures(false);
        controls.update({message: moved ? '已取消这次拖动。' : ''});
        requestDraw();
        return;
      }
      selectFixture(null);
      return;
    }
    if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      const delta = event.key === '[' ? -1 : 1;
      const step = event.shiftKey ? 15 : 1;
      const f = edit.selected;
      controls.actions.setFixtureAngle(f.id, (Number(f.rot) || 0) + delta * step);
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      if (selection.size > 1) controls.actions.deleteSelection();
      else controls.actions.deleteFixture(edit.selected.id);
    }
  });
  surface.addEventListener('pointercancel',endDrag);
  surface.addEventListener('lostpointercapture',endDrag);
  function zoomBy(factor,fromWheel=false) {
    const ratio=host.clientWidth/host.clientHeight;
    const minimum=(previewComponent ? .08 : 2.8)/Math.min(ratio,1);
    view.span=THREE.MathUtils.clamp(view.span*factor,minimum,21);
    tip.hidden=true;
    if (fromWheel) {
      clearTimeout(wheelIdleTimer);
      wheelIdleTimer = setTimeout(() => {
        wheelIdleTimer = 0;
        saveSettings();
        requestDraw();
      },140);
    } else {
      saveSettings();
    }
    requestDraw();
  }
  surface.addEventListener('wheel',event=>{
    if (storePreview) return;
    event.preventDefault();
    zoomBy(Math.exp(event.deltaY*.001),true);
  },{passive:false});

  function cancelWheelTimer() {
    clearTimeout(wheelIdleTimer);
    wheelIdleTimer = 0;
  }

  return {zoomBy, cancelWheelTimer};
}
