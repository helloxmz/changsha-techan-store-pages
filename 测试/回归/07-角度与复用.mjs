// 任意角度旋转、拖动净距标签、布局 JSON 导出与导入
const PORT = Number(process.env.CDP_PORT ?? 9333);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && (t.url.includes('page=model') || decodeURI(t.url).includes('模型.html')));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0;
const pending = new Map();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); }
};
const send = (method, params = {}) => {
  const id = ++seq;
  ws.send(JSON.stringify({id, method, params}));
  return new Promise(r => pending.set(id, r));
};
const evalJs = async expression => {
  const res = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? 'eval 失败');
  return res.result.value;
};
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1, ...extra});
const snapshot = () => evalJs('JSON.stringify(window.__storeEditor.getSnapshot())').then(JSON.parse);
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };

await send('Runtime.enable');
await evalJs('localStorage.clear()');
await send('Page.reload', {ignoreCache: true});
await sleep(900);
for (let i = 0; i < 80; i++) {
  if (await evalJs('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false)) break;
  await sleep(250);
}

// 1. 旋转数学：45° 时任意矩形的包围盒长宽相等，90° 时互换
const half0 = JSON.parse(await evalJs(`JSON.stringify(window.__storeEditor.actions.debugHalf('07', 0))`));
const half45 = JSON.parse(await evalJs(`JSON.stringify(window.__storeEditor.actions.debugHalf('07', 45))`));
const half90 = JSON.parse(await evalJs(`JSON.stringify(window.__storeEditor.actions.debugHalf('07', 90))`));
check('0° 包围盒等于原始尺寸', Math.abs(half0.halfX * 2 - 205) < 1 && Math.abs(half0.halfY * 2 - 462) < 1,
  `${half0.halfX}×${half0.halfY}`);
check('90° 包围盒长宽互换', Math.abs(half90.halfX - half0.halfY) < 1 && Math.abs(half90.halfY - half0.halfX) < 1,
  `${half90.halfX}×${half90.halfY}`);
check('45° 包围盒长宽相等', Math.abs(half45.halfX - half45.halfY) < 1, `${half45.halfX}×${half45.halfY}`);

// 2. 贴墙件转 45° 会插墙，应被拒绝并保持原角度
const before09B = (await snapshot()).fixtures.find(f => f.id === '09B');
const refused = await evalJs(`window.__storeEditor.actions.setFixtureAngle('09B', 45)`);
await sleep(250);
const after09B = (await snapshot()).fixtures.find(f => f.id === '09B');
check('转到插墙的角度会被拒绝', refused === false && after09B.rot === before09B.rot,
  `返回 ${refused}，rot ${after09B.rot}`);

// 3. 空地小桌可以转到任意角度（多点尝试，找到真有净空的落点）
await evalJs(`window.__storeEditor.actions.addFixture('side-table')`);
await sleep(250);
const freeTable = (await snapshot()).fixtures.at(-1);
const candidates = [[760, 1000], [700, 1080], [330, 1700], [640, 1760]];
let turned = false;
let usedSpot = null;
for (const [x, y] of candidates) {
  await evalJs(`window.__storeEditor.actions.debugTryMove(${JSON.stringify(freeTable.id)}, ${x}, ${y})`);
  await sleep(160);
  turned = await evalJs(`window.__storeEditor.actions.setFixtureAngle(${JSON.stringify(freeTable.id)}, 30)`);
  await sleep(180);
  const now = (await snapshot()).fixtures.find(f => f.id === freeTable.id);
  if (turned === true && now.rot === 30) { usedSpot = `${x},${y}`; break; }
}
const turnedFixture = (await snapshot()).fixtures.find(f => f.id === freeTable.id);
check('空地构件可转到任意角度', turned === true && turnedFixture.rot === 30,
  `rot=${turnedFixture.rot}${usedSpot ? ` @ ${usedSpot}` : '（无可用空地）'}`);

// 2. 拖动时出现净距标签
await evalJs(`window.__storeEditor.actions.selectFixture('07')`);
const p07 = await evalJs(`window.__storeEditor.actions.debugProject('07')`);
await mouse('mousePressed', p07.x, p07.y, {buttons: 1});
await sleep(60);
let sawLabels = false;
let tones = new Set();
for (let i = 1; i <= 6; i++) {
  await mouse('mouseMoved', p07.x - i * 6, p07.y + i * 3, {buttons: 1});
  await sleep(80);
  const state = await snapshot();
  if (state.dragMeasure?.length) {
    sawLabels = true;
    state.dragMeasure.forEach(m => tones.add(m.tone));
  }
}
check('拖动时显示净距标签', sawLabels, `tone=${[...tones].join(',')}`);
check('净距标签有屏幕坐标', await evalJs(`(() => {
  const s = window.__storeEditor.getSnapshot();
  return (s.dragMeasure ?? []).every(m => Number.isFinite(m.x) && Number.isFinite(m.y) && typeof m.text === 'string');
})()`));
check('画布上渲染出标签 DOM', await evalJs(`document.querySelectorAll('.measure').length > 0`),
  `${await evalJs(`document.querySelectorAll('.measure').length`)} 个`);
await mouse('mouseReleased', p07.x - 36, p07.y + 18, {buttons: 0});
await sleep(250);
check('松手后标签清空', ((await snapshot()).dragMeasure ?? []).length === 0);

// 3. 导出布局
await evalJs(`(() => {
  window.__exported = null;
  const original = URL.createObjectURL;
  URL.createObjectURL = blob => { blob.text().then(text => { window.__exported = text; }); return original(blob); };
  HTMLAnchorElement.prototype.click = function () {};
})()`);
await evalJs(`[...document.querySelectorAll('.editor-bar button')].find(b => b.textContent.includes('导出布局')).click()`);
await sleep(500);
const exported = JSON.parse(await evalJs('window.__exported'));
check('导出布局 JSON', Array.isArray(exported?.fixtures) && exported.fixtures.length > 10,
  `${exported?.fixtures?.length} 件，字段 ${Object.keys(exported.fixtures[0] ?? {}).join('/')}`);

// 4. 导入布局（两家门店复用同一套摆位）
const beforeCount = (await snapshot()).fixtures.length;
await evalJs(`(() => {
  const payload = {store: '其他门店', version: 1, fixtures: [
    {componentId: 'side-table', name: '复制小桌', left: 0.40, front: 0.60, rot: 90},
    {componentId: 'side-table', name: '复制小桌', left: 1.20, front: 0.60, rot: 0},
  ]};
  const input = document.querySelector('.editor-file input');
  const file = new File([JSON.stringify(payload)], 'layout.json', {type: 'application/json'});
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', {bubbles: true}));
})()`);
await sleep(1200);
const state = await snapshot();
check('导入布局新增构件', state.fixtures.length >= beforeCount + 2 && /新增 2 件/.test(state.message ?? ''),
  `${beforeCount} → ${state.fixtures.length}，提示「${state.message}」`);

// 5. 写回项目数据库的通道只在开发环境存在，且拒绝无效载荷
const writeCheck = await evalJs(`(async () => {
  const get = await fetch('/__write-database');
  const bad = await fetch('/__write-database', {method: 'POST', body: 'not a sqlite file'});
  const payload = await bad.json().catch(() => ({}));
  return JSON.stringify({getStatus: get.status, postStatus: bad.status, error: payload.error ?? ''});
})()`);
const writeResult = JSON.parse(writeCheck);
check('写回通道拒绝 GET', writeResult.getStatus === 405, `status=${writeResult.getStatus}`);
check('写回通道拒绝非 SQLite 载荷', writeResult.postStatus === 500 && /SQLite|太小/.test(writeResult.error),
  `status=${writeResult.postStatus}，${writeResult.error}`);

await evalJs('localStorage.clear()').catch(() => {});
const failed = results.filter(ok => !ok).length;
console.log(`\n结果：${results.length - failed}/${results.length} 通过`);
if (failed) { console.log('存在失败断言'); process.exitCode = 1; }
ws.close();
