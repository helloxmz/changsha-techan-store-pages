// 自动保存、离开保护、Esc 取消拖动、两件净距、等距分布
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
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

// 1. 两件选中给出净距
await evalJs(`window.__storeEditor.actions.selectFixture('05')`);
await evalJs(`window.__storeEditor.actions.toggleFixture('05A')`);
await sleep(250);
let state = await snapshot();
check('两件选中给出净距', state.selectedCount === 2 && Boolean(state.selectionGap),
  state.selectionGap ? `水平 ${state.selectionGap.x.toFixed(2)} m / 前后 ${state.selectionGap.y.toFixed(2)} m` : '无');

// 2. Esc 取消进行中的拖动
await evalJs(`window.__storeEditor.actions.selectFixture('07')`);
const p07 = await evalJs(`window.__storeEditor.actions.debugProject('07')`);
const before07 = (await snapshot()).fixtures.find(f => f.id === '07');
await mouse('mousePressed', p07.x, p07.y, {buttons: 1});
await sleep(60);
for (let i = 1; i <= 4; i++) {
  await mouse('mouseMoved', p07.x - i * 12, p07.y + i * 6, {buttons: 1});
  await sleep(45);
}
await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))`);
await sleep(200);
const afterEsc = (await snapshot()).fixtures.find(f => f.id === '07');
check('Esc 取消拖动回到起点',
  Math.abs(afterEsc.x - before07.x) < 1 && Math.abs(afterEsc.y - before07.y) < 1,
  `${afterEsc.x.toFixed(0)},${afterEsc.y.toFixed(0)} vs ${before07.x.toFixed(0)},${before07.y.toFixed(0)}`);
await mouse('mouseReleased', p07.x - 48, p07.y + 24, {buttons: 0});
await sleep(250);
const afterRelease = (await snapshot()).fixtures.find(f => f.id === '07');
check('取消后再松手不会二次移动', Math.abs(afterRelease.x - before07.x) < 1, `${afterRelease.x.toFixed(0)}`);

// 3. 自动保存
await evalJs(`window.__storeEditor.actions.addFixture('side-table')`);
await sleep(300);
check('改动后进入未保存状态', (await snapshot()).layoutDirty === true);
await sleep(3800);
state = await snapshot();
const draft = await evalJs('localStorage.getItem("changsha-store:database-draft") ? "yes" : "no"');
check('2.5 秒后自动保存', state.layoutDirty === false && draft === 'yes', `dirty=${state.layoutDirty}, draft=${draft}`);

// 4. 离开保护
await evalJs(`window.__storeEditor.actions.addFixture('side-table')`);
await sleep(300);
const guarded = await evalJs(`(() => { const e = new Event('beforeunload', {cancelable: true}); window.dispatchEvent(e); return e.defaultPrevented; })()`);
check('有未保存改动时拦截离开', guarded === true);

// 5. 等距分布：摆三张桌到过道已知空位，再水平等距
await evalJs('window.__storeEditor.actions.saveLayout()');
await sleep(300);
for (let i = 0; i < 3; i++) {
  await evalJs(`window.__storeEditor.actions.addFixture('side-table')`);
  await sleep(180);
}
state = await snapshot();
const tables = state.fixtures.filter(f => f.componentId === 'side-table' && f.id.startsWith('editor-')).slice(-3);
check('有 3 件可分布', tables.length === 3, tables.map(t => t.id).join(','));
const spots = [[380, 1000], [560, 1000], [740, 1000]];
for (let i = 0; i < 3; i++) {
  await evalJs(`window.__storeEditor.actions.debugTryMove(${JSON.stringify(tables[i].id)}, ${spots[i][0]}, ${spots[i][1]})`);
  await sleep(140);
}
await evalJs(`(() => {
  const ids = ${JSON.stringify(tables.map(t => t.id))};
  window.__storeEditor.actions.selectFixture(ids[0]);
  ids.slice(1).forEach(id => window.__storeEditor.actions.toggleFixture(id));
})()`);
await sleep(250);
const okDist = await evalJs(`window.__storeEditor.actions.distributeSelection('x')`);
await sleep(320);
const sorted = (await snapshot()).fixtures
  .filter(f => tables.some(t => t.id === f.id))
  .sort((a, b) => a.x - b.x);
const gapList = [
  sorted[1].x - (sorted[0].x + sorted[0].w),
  sorted[2].x - (sorted[1].x + sorted[1].w),
];
check('等距分布返回成功', okDist === true, `ok=${okDist}`);
check('分布后间距相等', Math.abs(gapList[0] - gapList[1]) < 1.5, `间距 ${gapList.map(g => g.toFixed(1)).join(' / ')} 单位`);
const pairOverlap = await evalJs(`(() => {
  const ids = ${JSON.stringify(tables.map(t => t.id))};
  const pairs = JSON.parse(JSON.stringify(window.__storeEditor.actions.debugOverlaps()));
  return pairs.some(pair => ids.includes(pair[0]) && ids.includes(pair[1]));
})()`);
check('分布后三件彼此不重叠', pairOverlap === false);

await evalJs('localStorage.clear()').catch(() => {});
const failed = results.filter(ok => !ok).length;
console.log(`\n结果：${results.length - failed}/${results.length} 通过`);
if (failed) { console.log('存在失败断言'); process.exitCode = 1; }
ws.close();
