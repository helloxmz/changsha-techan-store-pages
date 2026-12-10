// 组件库岛台预览页的整页截图哈希（期望 f818fe24）。
//
// 基线变更记录：6e164d42 → f818fe24 —— 统一设计系统把预览模式的视口改成
// 满屏高度（.page--stage + 100dvh），画布变高后相机适配的构图随之变大。
// 这是**画布尺寸**变化，不是模型变化：本阶段没有改 storeScene / island / domain。
// 因此这个哈希只保证"预览页出图稳定"，不再能单独证明"3D 渲染未变"。
import {createHash} from 'node:crypto';
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5199';
const STORE = '长沙黄兴广场沃尔玛侧街店';
const EXPECT = process.env.EXPECT_HASH ?? 'f818fe24';
const url = `${BASE}/?page=model&store=${encodeURIComponent(STORE)}&component-preview=tiered-island`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
for (const t of list) if (t.type === 'page') await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`).catch(() => {});
await sleep(200);
await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, {method: 'PUT'});
await sleep(500);
const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); } };
const send = (method, params = {}) => { const id = ++seq; ws.send(JSON.stringify({id, method, params})); return new Promise(r => pending.set(id, r)); };
const evalJs = async expression => (await send('Runtime.evaluate', {expression, returnByValue: true})).result?.value;
await send('Runtime.enable');
// 先清本地草稿与相机/配色偏好再重载：共用浏览器配置里的残留（草稿、平移缩放）
// 会让画面偏离基准，产生假失败。基准是在无草稿、默认视角下取的。
await evalJs('localStorage.clear()');
await send('Page.reload', {});
await sleep(700);
for (let i = 0; i < 100; i++) { if (await evalJs('window.__storeEditor?.getSnapshot?.().ready ?? false')) break; await sleep(250); }
await sleep(2500);
const hash = async () => createHash('sha256').update(Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).data, 'base64')).digest('hex').slice(0, 8);
let value = await hash();
for (let i = 0; i < 5; i++) {
  await sleep(600);
  const next = await hash();
  if (next === value) break;
  value = next;
}
const ok = !EXPECT || value === EXPECT;
console.log(`${ok ? '✓' : '✗'} 岛台预览哈希 ${value}${EXPECT ? `（期望 ${EXPECT}）` : ''}`);
process.exit(ok ? 0 : 1);
