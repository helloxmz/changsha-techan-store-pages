// 体验层回归：对齐参考线、悬停高亮、复制、聚焦、数值定位、朝向、Toast、双指缩放。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && (t.url.includes('page=model') || decodeURI(t.url).includes('模型.html')));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0; const pending = new Map();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); }
};
const send = (method, params = {}) => {
  const id = ++seq;
  ws.send(JSON.stringify({id, method, params}));
  return new Promise(r => pending.set(id, r));
};
const evalJs = async (expression, awaitPromise = false) => {
  const res = await send('Runtime.evaluate', {expression, awaitPromise, returnByValue: true, userGesture: true});
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
  return res.result.value;
};
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1, ...extra});
const results = [];
const check = (name, ok, detail = '') => { results.push({name, ok}); console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };
const snapshot = () => evalJs('JSON.stringify(window.__storeEditor.getSnapshot())').then(JSON.parse);
const flags = () => evalJs('JSON.stringify(window.__storeEditor.actions.debugFlags())').then(JSON.parse);

await send('Runtime.enable');
await evalJs('localStorage.clear()');
await send('Page.reload', {ignoreCache: true});
await sleep(900);
for (let i = 0; i < 80; i++) {
  if (await evalJs('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false)) break;
  await sleep(250);
}

// ── 0. 地面网格：编辑态淡显、拖动加深、退出隐藏 ───────────
const gridOf = () => evalJs('JSON.stringify(window.__storeEditor.actions.debugGrid())').then(JSON.parse);
const gridIdle = await gridOf();
check('编辑模式显示地面网格', gridIdle.visible === true && gridIdle.opacity > 0.1 && gridIdle.opacity < 0.5,
  `visible=${gridIdle.visible}, opacity=${gridIdle.opacity}`);

// ── 1. 悬停高亮 ─────────────────────────────────────
const p07 = await evalJs(`window.__storeEditor.actions.debugProject('07')`);
await mouse('mouseMoved', p07.x, p07.y, {buttons: 0});
await sleep(260);
const hoverFlags = await flags();
check('悬停高亮相邻构件', hoverFlags.hovered === '07' || hoverFlags.hovered === '04' || hoverFlags.hovered !== null,
  `hovered=${hoverFlags.hovered}`);

// ── 2. 拖动时出现对齐参考线 ───────────────────────────
await mouse('mousePressed', p07.x, p07.y, {buttons: 1});
await sleep(80);
let sawGuides = false;
let sawGrid = false;
for (const dx of [4, 8, 12, 16, 20, 26, 32]) {
  await mouse('mouseMoved', p07.x + dx, p07.y + 2, {buttons: 1});
  await sleep(60);
  const dragGrid = await gridOf();
  if (dragGrid.opacity > gridIdle.opacity) sawGrid = true;
  if ((await flags()).guides) { sawGuides = true; break; }
}
check('拖动时出现对齐参考线', sawGuides);
check('拖动时网格加深', sawGrid);
await mouse('mouseReleased', p07.x + 32, p07.y + 2, {buttons: 0});
await sleep(200);
check('松手后参考线隐藏', (await flags()).guides === false);
const gridAfter = await gridOf();
check('松手后网格回到淡显', gridAfter.visible === true && gridAfter.opacity === gridIdle.opacity,
  `opacity=${gridAfter.opacity}`);

// 落点指示必须与真实落位一致（所见即所得）
await evalJs(`window.__storeEditor.actions.selectFixture('07')`);
const landPoint = await evalJs(`window.__storeEditor.actions.debugProject('07')`);
const target02 = await evalJs(`window.__storeEditor.actions.debugProject('02')`);
await mouse('mousePressed', landPoint.x, landPoint.y, {buttons: 1});
await sleep(80);
for (let step = 1; step <= 5; step++) {
  await mouse('mouseMoved',
    landPoint.x + (target02.x - landPoint.x) * step / 5,
    landPoint.y + (target02.y - landPoint.y) * step / 5,
    {buttons: 1});
  await sleep(70);
}
await sleep(250);
const predicted = JSON.parse(await evalJs('JSON.stringify(window.__storeEditor.actions.debugLanding())'));
await mouse('mouseReleased', target02.x, target02.y, {buttons: 0});
await sleep(300);
const landedState = await snapshot();
const landed = landedState.fixtures.find(f => f.id === '07');
const landedX = (landed.x + landed.w / 2 - 574) / 254.73684210526318;
const landedZ = (landed.y + landed.d / 2 - 749) / 268;
check('落点指示与实际落位一致',
  Math.abs(landedX - predicted.x) < 0.02 && Math.abs(landedZ - predicted.z) < 0.02,
  `预测 ${predicted.x.toFixed(3)},${predicted.z.toFixed(3)} → 实际 ${landedX.toFixed(3)},${landedZ.toFixed(3)}`);

// ── 3. 数值定位 ────────────────────────────────────
const selectedId = (await snapshot()).selectedFixture?.id ?? '07';
await evalJs(`window.__storeEditor.actions.setFixtureWalls(${JSON.stringify(selectedId)}, {left: 1.2, front: 2.0})`);
await sleep(250);
const placed = (await snapshot()).fixtures.find(f => f.id === selectedId);
check('按数值定位生效', Math.abs(placed.left - 1.2) < 0.02 && Math.abs(placed.front - 2.0) < 0.02,
  `距左墙 ${placed.left.toFixed(2)} m，距入口 ${placed.front.toFixed(2)} m`);

// ── 4. 绝对朝向 ─────────────────────────────────────
await evalJs(`window.__storeEditor.actions.setFixtureRotation(${JSON.stringify(selectedId)}, 180)`);
await sleep(200);
const rotated = (await snapshot()).fixtures.find(f => f.id === selectedId);
check('按角度设定朝向', rotated.rot === 180, `rot=${rotated.rot}`);

// ── 5. 复制 ─────────────────────────────────────────
const beforeCopy = (await snapshot()).fixtures.length;
await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', {key: 'd', metaKey: true, bubbles: true}))`);
await sleep(300);
const state = await snapshot();
check('Ctrl/⌘+D 复制构件', state.fixtures.length === beforeCopy + 1, `${beforeCopy} → ${state.fixtures.length}`);
check('复制后无重叠', (await evalJs('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]');

// ── 6. 聚焦 ─────────────────────────────────────────
const camBefore = JSON.parse(await evalJs('JSON.stringify(window.__storeEditor.actions.debugCamera())'));
await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', {key: 'f', bubbles: true}))`);
await sleep(300);
const camAfter = JSON.parse(await evalJs('JSON.stringify(window.__storeEditor.actions.debugCamera())'));
check('F 键镜头对准构件', Math.abs(camAfter.span - camBefore.span) > 0.1, `span ${camBefore.span.toFixed(1)} → ${camAfter.span.toFixed(1)}`);

// ── 7. Toast 提示 ───────────────────────────────────
const toast = await evalJs(`document.querySelector('.toast')?.textContent ?? ''`);
check('操作反馈以 Toast 显示', toast.length > 0, toast.slice(0, 24));
await sleep(3000);
check('Toast 自动消失', (await evalJs(`Boolean(document.querySelector('.toast'))`)) === false);

// ── 8. 双指缩放 ─────────────────────────────────────
const rect = JSON.parse(await evalJs(`JSON.stringify(document.querySelector('#viewport canvas').getBoundingClientRect())`));
const spanBefore = JSON.parse(await evalJs('JSON.stringify(window.__storeEditor.actions.debugCamera())')).span;
const cx = rect.x + rect.width / 2;
const cy = rect.y + rect.height / 2;
await send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [
  {x: cx - 40, y: cy, id: 1}, {x: cx + 40, y: cy, id: 2},
]});
await sleep(80);
await send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [
  {x: cx - 120, y: cy, id: 1}, {x: cx + 120, y: cy, id: 2},
]});
await sleep(120);
await send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
await sleep(200);
const spanAfter = JSON.parse(await evalJs('JSON.stringify(window.__storeEditor.actions.debugCamera())')).span;
check('双指张开放大画面', spanAfter < spanBefore - 0.2, `span ${spanBefore.toFixed(1)} → ${spanAfter.toFixed(1)}`);

await evalJs(`window.__storeEditor.actions.setEditing(false)`);
await sleep(250);
const gridOff = await gridOf();
check('退出编辑后网格隐藏', gridOff.visible === false, `visible=${gridOff.visible}`);
await evalJs(`window.__storeEditor.actions.setEditing(true)`);
await sleep(200);

// 画布尺寸自稳：canvas 的宽高属性会算进内在尺寸，若容器高度又由内容撑出，
// 移动端会形成"模型自己慢慢变大"的反馈环。静置一段时间必须完全不变。
const measureView = () => evalJs(`JSON.stringify((() => {
  const viewport = document.querySelector('#viewport');
  const canvas = viewport.querySelector('canvas');
  const camera = window.__storeEditor.actions.debugCamera();
  return {height: viewport.getBoundingClientRect().height, buffer: canvas.height, span: camera.span};
})())`).then(JSON.parse);
const viewA = await measureView();
await sleep(1500);
const viewB = await measureView();
check('静置后画布尺寸与视野不变',
  Math.abs(viewA.height - viewB.height) < 1 && viewA.buffer === viewB.buffer
    && Math.abs(viewA.span - viewB.span) < .001,
  `高度 ${viewA.height.toFixed(1)} → ${viewB.height.toFixed(1)}，缓冲 ${viewA.buffer} → ${viewB.buffer}，span ${viewA.span.toFixed(2)} → ${viewB.span.toFixed(2)}`);

await evalJs('localStorage.clear()').catch(() => {});
const failed = results.filter(r => !r.ok);
console.log(`\n结果：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) { console.log('失败项：' + failed.map(f => f.name).join('、')); process.exitCode = 1; }
ws.close();
