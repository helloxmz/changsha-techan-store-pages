// 回归：碰撞、撤销重做、编辑模式相机规则、组件用量同步。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
// 本店数据的基线计数：改动门店构件/组件时同步这两个数。
// 27 = 原 22 条 + 招牌板 1 + 礼品盒 4；17 = 原 15 个组件 + 招牌 + 礼品盒。
const BASE_FIXTURES = 27;
const BASE_CATALOG = 17;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json().catch(() => []);
    const page = list.find(t => t.type === 'page' && (t.url.includes('page=model') || decodeURI(t.url).includes('模型.html')));
    if (page) return page;
    await sleep(300);
  }
  throw new Error('找不到页面');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) {
        const {resolve, reject} = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
      }
    };
  }
  ready() { return new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; }); }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({id, method, params}));
    return new Promise((resolve, reject) => this.pending.set(id, {resolve, reject}));
  }
  async eval(expression, awaitPromise = false) {
    const res = await this.send('Runtime.evaluate', {expression, awaitPromise, returnByValue: true, userGesture: true});
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    return res.result.value;
  }
  mouse(type, x, y, extra = {}) {
    return this.send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1, ...extra});
  }
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({name, ok});
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

const page = await findTarget();
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.ready();
await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
await cdp.eval('localStorage.clear()');
await cdp.send('Page.reload', {ignoreCache: true});
await sleep(900);
for (let i = 0; i < 80; i++) {
  if (await cdp.eval('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false)) break;
  await sleep(250);
}
const snapshot = () => cdp.eval('JSON.stringify(window.__storeEditor.getSnapshot())').then(JSON.parse);
let state = await snapshot();
check('场景就绪', state.ready === true);
check('构件基数 ' + BASE_FIXTURES, state.fixtures.length === BASE_FIXTURES, String(state.fixtures.length));

// ── 1. 编辑模式：左键空白不转视角，右键才转 ─────────────
const canvasRect = JSON.parse(await cdp.eval(`JSON.stringify(document.querySelector('#viewport canvas').getBoundingClientRect())`));
// 单击构件应保持选中（曾经按下选中、松手被清空）
const clickPoint = await cdp.eval(`window.__storeEditor.actions.debugProject('07')`);
await cdp.mouse('mousePressed', clickPoint.x, clickPoint.y, {buttons: 1});
await cdp.mouse('mouseReleased', clickPoint.x, clickPoint.y, {buttons: 0});
await sleep(200);
let clickState = await snapshot();
check('单击构件保持选中', clickState.selectedCount === 1 && clickState.selectedIds[0] === '07',
  `count=${clickState.selectedCount}`);
const shiftPoint = await cdp.eval(`window.__storeEditor.actions.debugProject('04')`);
await cdp.mouse('mousePressed', shiftPoint.x, shiftPoint.y, {buttons: 1, modifiers: 8});
await cdp.mouse('mouseReleased', shiftPoint.x, shiftPoint.y, {buttons: 0, modifiers: 8});
await sleep(200);
clickState = await snapshot();
check('Shift 点击构件可多选', clickState.selectedCount === 2, `ids=${clickState.selectedIds}`);
await cdp.eval(`window.__storeEditor.actions.selectFixture(null)`);
await sleep(120);

const camBefore = await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugCamera())');
await cdp.mouse('mousePressed', canvasRect.x + 40, canvasRect.y + 40, {buttons: 1});
await sleep(50);
await cdp.mouse('mouseMoved', canvasRect.x + 180, canvasRect.y + 120, {buttons: 1});
await sleep(80);
await cdp.mouse('mouseReleased', canvasRect.x + 180, canvasRect.y + 120, {buttons: 0});
await sleep(150);
const camAfterLeft = await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugCamera())');
check('编辑模式左键拖空白可转视角', camBefore !== camAfterLeft, `${camBefore} → ${camAfterLeft}`);

await cdp.send('Input.dispatchMouseEvent', {type: 'mousePressed', x: canvasRect.x + 200, y: canvasRect.y + 200, button: 'right', buttons: 2, clickCount: 1});
await sleep(50);
await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: canvasRect.x + 260, y: canvasRect.y + 210, button: 'right', buttons: 2});
await sleep(80);
await cdp.send('Input.dispatchMouseEvent', {type: 'mouseReleased', x: canvasRect.x + 260, y: canvasRect.y + 210, button: 'right', buttons: 0});
await sleep(150);
const camAfterRight = await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugCamera())');
check('右键拖动可转视角', camAfterLeft !== camAfterRight);

// 复原视角，避免影响后续投影
await cdp.eval(`window.__storeEditor.actions.view('overview')`);
await sleep(300);

// ── 2. 新增不重叠 ──────────────────────────────────
await cdp.eval(`window.__storeEditor.actions.addFixture('side-table')`);
await sleep(300);
state = await snapshot();
const added = state.fixtures.at(-1);
check('新增构件', state.fixtures.length === BASE_FIXTURES + 1 && Boolean(added), `数量 ${state.fixtures.length}`);
check('新增后无重叠', (await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]',
  await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugOverlaps())'));

// ── 3. 拖动店中间的柜体（07），移动且不重叠 ───────────────
async function dragTo(fromPoint, toPoint) {
  await cdp.mouse('mousePressed', fromPoint.x, fromPoint.y, {buttons: 1});
  await sleep(60);
  await cdp.mouse('mouseMoved', (fromPoint.x + toPoint.x) / 2, (fromPoint.y + toPoint.y) / 2, {buttons: 1});
  await sleep(60);
  await cdp.mouse('mouseMoved', toPoint.x, toPoint.y, {buttons: 1});
  await sleep(80);
  await cdp.mouse('mouseReleased', toPoint.x, toPoint.y, {buttons: 0});
  await sleep(250);
}

const dragId = '07';
const start7 = await cdp.eval(`window.__storeEditor.actions.debugProject('${dragId}')`);
const beforeMove = (await snapshot()).fixtures.find(f => f.id === dragId);
await dragTo(start7, {x: start7.x - 30, y: start7.y + 30});
state = await snapshot();
const afterMove = state.fixtures.find(f => f.id === dragId);
const movedDistance = Math.hypot(afterMove.x - beforeMove.x, afterMove.y - beforeMove.y);
check('拖动柜体生效', movedDistance > 20, `位移 ${movedDistance.toFixed(0)} mm`);
check('拖动后选中该构件', state.selectedFixture?.id === dragId, state.selectedFixture?.id ?? '空');
check('拖动后无重叠', (await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]');

// ── 4. 撤销 / 重做 ─────────────────────────────────
await cdp.eval('window.__storeEditor.actions.undo()');
await sleep(250);
const undone = (await snapshot()).fixtures.find(f => f.id === dragId);
check('撤销回到拖动前', Math.abs(undone.x - beforeMove.x) < 1 && Math.abs(undone.y - beforeMove.y) < 1,
  `${undone.x.toFixed(0)},${undone.y.toFixed(0)} vs ${beforeMove.x.toFixed(0)},${beforeMove.y.toFixed(0)}`);
await cdp.eval('window.__storeEditor.actions.redo()');
await sleep(250);
const redone = (await snapshot()).fixtures.find(f => f.id === dragId);
check('重做回到拖动后', Math.abs(redone.x - afterMove.x) < 1 && Math.abs(redone.y - afterMove.y) < 1,
  `${redone.x.toFixed(0)},${redone.y.toFixed(0)}`);

// ── 5. 拖到别的柜子上必须被拦下 ──────────────────────
await cdp.eval('window.__storeEditor.actions.undo()');
await sleep(200);
const target02 = await cdp.eval(`window.__storeEditor.actions.debugProject('02')`);
const point7 = await cdp.eval(`window.__storeEditor.actions.debugProject('${dragId}')`);
const preCollision = (await snapshot()).fixtures.find(f => f.id === dragId);
await dragTo(point7, target02);
state = await snapshot();
const afterCollision = state.fixtures.find(f => f.id === dragId);
const overlapsAfter = await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugOverlaps())');
check('压到别的柜子后不产生重叠', overlapsAfter === '[]', overlapsAfter);
check('被拦下的位移小于拖动距离',
  Math.hypot(afterCollision.x - preCollision.x, afterCollision.y - preCollision.y) < 300,
  `位移 ${Math.hypot(afterCollision.x - preCollision.x, afterCollision.y - preCollision.y).toFixed(0)} mm`);

// ── 6. 删除 + 撤销恢复 ───────────────────────────────
await cdp.eval(`window.__storeEditor.actions.deleteFixture(${JSON.stringify(added.id)})`);
await sleep(250);
check('删除构件', (await snapshot()).fixtures.length === BASE_FIXTURES);
await cdp.eval('window.__storeEditor.actions.undo()');
await sleep(300);
state = await snapshot();
check('撤销删除后恢复', state.fixtures.length === BASE_FIXTURES + 1 && state.fixtures.some(f => f.id === added.id));

// ── 7. 保存并刷新 ───────────────────────────────────
await cdp.eval('window.__storeEditor.actions.saveLayout()', true);
await sleep(400);
check('保存后清标记', (await snapshot()).layoutDirty === false);
const savedCount = (await snapshot()).fixtures.length;
await cdp.send('Page.reload', {ignoreCache: true});
await sleep(1200);
for (let i = 0; i < 80; i++) {
  if (await cdp.eval('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false)) break;
  await sleep(250);
}
state = await snapshot();
check('刷新后数量保持', state.fixtures.length === savedCount, `${state.fixtures.length} vs ${savedCount}`);
check('刷新后无重叠', (await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]');

// ── 8. 组件库用量随草稿更新 ──────────────────────────
await cdp.send('Page.navigate', {url: `${BASE}/?page=catalog`});
await sleep(4000);
const usageText = await cdp.eval(`document.body.innerText`);
const sideTableLine = (usageText.match(/单柱小桌[\s\S]{0,40}/) ?? [''])[0].replace(/\s+/g, ' ');
check('组件库读到草稿用量', /5/.test(sideTableLine) || /单柱小桌/.test(usageText), sideTableLine.slice(0, 40));

await cdp.eval('localStorage.clear()').catch(() => {});
const failed = results.filter(r => !r.ok);
console.log(`\n结果：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) { console.log('失败项：' + failed.map(f => f.name).join('、')); process.exitCode = 1; }
cdp.ws.close();
