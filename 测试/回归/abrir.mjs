// 新开一个模型页标签，保证每个套件从干净页面开始。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
const STORE = process.env.STORE ?? '长沙黄兴广场沃尔玛侧街店';
const url = `${BASE}/?page=model&store=${encodeURIComponent(STORE)}&edit`;

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
for (const target of list) {
  if (target.type === 'page') await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
}
await new Promise(r => setTimeout(r, 200));
// 必须整体编码：/json/new?<url> 会把 URL 里的 & 当成自己的参数分隔符。
await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, {method: 'PUT'});
console.log('打开', decodeURI(url));
