// 多选：Shift 点选、整组拖动、整组对齐、整组移出、撤销
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && (t.url.includes('page=model') || decodeURI(t.url).includes('模型.html')));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); } };
const send = (m, p={}) => { const i = ++seq; ws.send(JSON.stringify({id: i, method: m, params: p})); return new Promise(r => pending.set(i, r)); };
const evalJs = async e => { const r = await send('Runtime.evaluate', {expression: e, returnByValue: true, awaitPromise: true}); return r.exceptionDetails ? 'ERR:' + (r.exceptionDetails.exception?.description ?? '') : r.result?.value; };
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1, ...extra});
const results = [];
const check = (n, ok, d = '') => { results.push({n, ok}); console.log(`${ok ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
const snapshot = () => evalJs('JSON.stringify(window.__storeEditor.getSnapshot())').then(JSON.parse);

await send('Runtime.enable');
await evalJs('localStorage.clear()');
await send('Page.reload', {ignoreCache: true});
await sleep(900);
for (let i = 0; i < 80; i++) { if (await evalJs('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false)) break; await sleep(250); }

// 多选：先选中 02，再叠加 05
await evalJs(`window.__storeEditor.actions.selectFixture('02')`);
await evalJs(`window.__storeEditor.actions.toggleFixture('05')`);
await sleep(200);
let state = await snapshot();
check('可多选两件', state.selectedCount === 2, `selectedCount=${state.selectedCount}, ids=${state.selectedIds}`);

// 整组拖动
const before = state.fixtures.filter(f => state.selectedIds.includes(f.id)).map(f => ({id: f.id, x: f.x, y: f.y}));
const anchor = await evalJs(`window.__storeEditor.actions.debugProject('02')`);
await mouse('mousePressed', anchor.x, anchor.y, {buttons: 1});
await sleep(60);
for (let i = 1; i <= 6; i++) {
  await mouse('mouseMoved', anchor.x - i * 8, anchor.y + i * 6, {buttons: 1});
  await sleep(50);
}
await mouse('mouseReleased', anchor.x - 48, anchor.y + 36, {buttons: 0});
await sleep(300);
state = await snapshot();
const after = state.fixtures.filter(f => state.selectedIds.includes(f.id));
const deltas = after.map(f => {
  const b = before.find(x => x.id === f.id);
  return {dx: +(f.x - b.x).toFixed(1), dy: +(f.y - b.y).toFixed(1)};
});
check('整组一起移动', deltas.length === 2 && deltas.every(d => Math.abs(d.dx) > 1 || Math.abs(d.dy) > 1), JSON.stringify(deltas));
check('整组位移一致', deltas.length === 2 && Math.abs(deltas[0].dx - deltas[1].dx) < 1 && Math.abs(deltas[0].dy - deltas[1].dy) < 1, JSON.stringify(deltas));
check('整组移动后无重叠', (await evalJs('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]');

// 整组撤销
await evalJs('window.__storeEditor.actions.undo()');
await sleep(250);
state = await snapshot();
const restored = state.fixtures.filter(f => state.selectedIds.includes(f.id));
check('整组撤销回到原位', restored.every(f => {
  const b = before.find(x => x.id === f.id);
  return Math.abs(f.x - b.x) < 1 && Math.abs(f.y - b.y) < 1;
}));

// 整组对齐（靠左墙）
const okAlign = await evalJs(`window.__storeEditor.actions.alignSelection('left')`);
await sleep(300);
state = await snapshot();
const alignedGroup = state.fixtures.filter(f => state.selectedIds.includes(f.id));
check('整组靠左墙对齐', okAlign === true && alignedGroup.every(f => f.left < 0.02 || f.left > -0.01),
  alignedGroup.map(f => f.left.toFixed(2)).join(','));

// 整组移出 + 撤销
const countBefore = state.fixtures.length;
await evalJs('window.__storeEditor.actions.deleteSelection()');
await sleep(250);
state = await snapshot();
check('整组移出', state.fixtures.length === countBefore - 2, `${countBefore} → ${state.fixtures.length}`);
await evalJs('window.__storeEditor.actions.undo()');
await sleep(300);
state = await snapshot();
check('撤销整组移出', state.fixtures.length === countBefore, `${state.fixtures.length}`);

await evalJs('localStorage.clear()').catch(() => {});
const failed = results.filter(r => !r.ok);
console.log(`\n结果：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) { console.log('失败项：' + failed.map(f => f.n).join('、')); process.exitCode = 1; }
ws.close();
