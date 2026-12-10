// 截图哈希：模型页 overview 整页 PNG，sha256 前 8 位。
// 用途：组件化/结构迁移后确认画面逐像素未变（回归全绿也不代表没白屏）。
//
// 这个哈希包含页面外壳（头部、工具条、视口高度），所以**改版式就会变**。
// 基线变更记录：
//   50e260c2 → 6abc5a7a —— 统一设计系统：头部改成"面包屑 + 标题 + 说明"两行，
//   主区改用 .page--stage 让视口吃掉整屏高度，画布因此比原来高。
//   6abc5a7a → cb5fe047 —— 界面配色改成中性黑白灰（绿色只留给店铺配色），
//   页面底色与文字色变化，模型本身没动。
//   cb5fe047 → 19b8d238 —— 招牌板与礼品盒从"结构/柜内画死"改为组件构件
//   （kind: 'shop-sign' / 'gift-box'），绘制顺序与网格划分变化，几何位置不变。
// 注意：这两次都改了画布尺寸/页面底色，所以第 10 套（纯画布预览）也会跟着变；
// "3D 代码没改"要用 git diff 证明（storeScene / island / domain 均无改动），
// 不能只靠第 10 套哈希不变来证明。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5199';
const STORE = process.env.STORE ?? '长沙黄兴广场沃尔玛侧街店';
const EXPECT = process.env.EXPECT_HASH ?? '19b8d238';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const {createHash} = await import('node:crypto');

const url = `${BASE}/?page=model&store=${encodeURIComponent(STORE)}`;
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
const evalJs = async (expression) => (await send('Runtime.evaluate', {expression, returnByValue: true})).result?.value;
await send('Runtime.enable');
// 先清本地草稿与相机/配色偏好再重载：共用浏览器配置里的残留（草稿、平移缩放）
// 会让画面偏离基准，产生假失败。基准是在无草稿、默认视角下取的。
await evalJs('localStorage.clear()');
await send('Page.reload', {});
await sleep(700);
for (let i = 0; i < 80; i++) { if (await evalJs('window.__storeEditor?.getSnapshot?.().ready ?? false')) break; await sleep(250); }
// 等首帧、品牌 logo 与阴影贴图落定
await sleep(2500);
// 抓两次必须完全一致：首帧偶有单像素抗锯齿抖动，只认稳定帧。
async function capture() {
  const shot = await send('Page.captureScreenshot', {format: 'png'});
  const png = Buffer.from(shot.data, 'base64');
  return {png, hash: createHash('sha256').update(png).digest('hex').slice(0, 8)};
}
let {png, hash} = await capture();
for (let attempt = 0; attempt < 5; attempt++) {
  await sleep(600);
  const next = await capture();
  if (next.hash === hash) break;
  ({png, hash} = next);
}
const {writeFileSync} = await import('node:fs');
writeFileSync(process.env.SHOT_PATH ?? '/tmp/model-overview.png', png);
const ok = EXPECT ? hash === EXPECT : true;
console.log(`${ok ? '✓' : '✗'} 截图哈希 ${hash}${EXPECT ? `（期望 ${EXPECT}）` : ''} — ${png.length} 字节`);
process.exit(ok ? 0 : 1);
