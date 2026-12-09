// 新开一个模型页标签，保证每个套件从干净页面开始。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
const STORE = process.env.STORE ?? '长沙黄兴广场沃尔玛侧街店';
const url = `${BASE}/门店/${encodeURIComponent(STORE)}/模型.html?edit`;

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
for (const target of list) {
  if (target.type === 'page') await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
}
await new Promise(r => setTimeout(r, 200));
await fetch(`http://127.0.0.1:${PORT}/json/new?${url}`, {method: 'PUT'});
console.log('打开', decodeURI(url));
