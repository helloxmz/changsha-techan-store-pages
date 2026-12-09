// 真实高度碰撞 + 岛台可编辑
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
const results = [];
const check = (name, ok, detail = '') => { results.push({name, ok}); console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };
const snapshot = () => evalJs('JSON.stringify(window.__storeEditor.getSnapshot())').then(JSON.parse);

await send('Runtime.enable');
await evalJs('localStorage.clear()');
await send('Page.reload', {ignoreCache: true});
await sleep(900);
for (let i = 0; i < 80; i++) { if (await evalJs('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false)) break; await sleep(250); }

const state = await snapshot();
check('岛台进入可编辑列表', state.fixtures.some(f => f.id === '08'), `${state.fixtures.length} 个`);
check('初始布局无重叠', (await evalJs('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]');

const pick = id => state.fixtures.find(f => f.id === id);
const c05 = {x: pick('05').x + pick('05').w / 2, y: pick('05').y + pick('05').d / 2};
const c05a = {x: pick('05A').x + pick('05A').w / 2, y: pick('05A').y + pick('05A').d / 2};

// 上柜叠到底柜正上方：垂直区间不重叠，应允许
const stacked = JSON.parse(await evalJs(`JSON.stringify(window.__storeEditor.actions.debugTryMove('05A', ${c05.x}, ${c05.y}))`));
check('上柜可叠到底柜上方', stacked.ok === true, `blocker=${stacked.blocker}`);

// 落地柜压到另一个落地柜：应被拦
const c07 = {x: pick('07').x + pick('07').w / 2, y: pick('07').y + pick('07').d / 2};
const blocked = JSON.parse(await evalJs(`JSON.stringify(window.__storeEditor.actions.debugTryMove('07', ${c05.x}, ${c05.y}))`));
check('落地柜不能压另一个落地柜', blocked.ok === false && Boolean(blocked.blocker), `blocker=${blocked.blocker}`);
await evalJs(`window.__storeEditor.actions.debugTryMove('07', ${c07.x}, ${c07.y})`);

// 复原 05A 到原位
await evalJs(`window.__storeEditor.actions.debugTryMove('05A', ${c05a.x}, ${c05a.y})`);
check('复原后无重叠', (await evalJs('JSON.stringify(window.__storeEditor.actions.debugOverlaps())')) === '[]');

// 一键对齐：接油槽是配件（不参与碰撞），贴墙必定可行
const trayBefore = (await snapshot()).fixtures.find(f => f.id === '04-tray');
await evalJs(`window.__storeEditor.actions.alignFixtureTo('04-tray', 'back')`);
await sleep(250);
let tray = (await snapshot()).fixtures.find(f => f.id === '04-tray');
check('靠后墙对齐', tray.front > 8, `距入口 ${tray.front.toFixed(2)} m（原 ${trayBefore.front.toFixed(2)}）`);
check('对齐改变了位置', Math.abs(tray.front - trayBefore.front) > 0.5, `${trayBefore.front.toFixed(2)} → ${tray.front.toFixed(2)}`);
await evalJs('window.__storeEditor.actions.undo()');
await sleep(250);
tray = (await snapshot()).fixtures.find(f => f.id === '04-tray');
check('对齐可撤销', tray && Math.abs(tray.front - trayBefore.front) < 0.05,
  tray ? `回到距入口 ${tray.front.toFixed(2)} m` : '构件丢失');

await evalJs('localStorage.clear()').catch(() => {});
const failed = results.filter(r => !r.ok);
console.log(`\n结果：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) { console.log('失败项：' + failed.map(f => f.name).join('、')); process.exitCode = 1; }
ws.close();
