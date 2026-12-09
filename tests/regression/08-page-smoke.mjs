// 页面冒烟：五个入口都能渲染、无 JS 异常，组件库缩略图能把缩略图渲染出来。
// 这套存在的理由：src 目录重构或改样式后，模型页的回归全过但别的页面可能已经白屏。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 静态检查：样式由页面模块自己 import（单入口后 index.html 不再有 <link>）。
// 组件库曾漏掉 catalog.css 的 import，页面裸奔成默认列表样式，而当时这套回归全绿。
const {readFileSync, readdirSync} = await import('node:fs');
const {fileURLToPath} = await import('node:url');
const pagesDir = fileURLToPath(new URL('../../src/pages/', import.meta.url));
const unstyled = readdirSync(pagesDir)
  .filter(file => /\.tsx$/.test(file))
  .filter(file => !/import\s+['"]\.\.\/styles\/[\w-]+\.css['"]/.test(readFileSync(pagesDir + file, 'utf8')));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let seq = 0;
const pending = new Map();
const errors = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') {
    errors.push((m.params.exceptionDetails.exception?.description ?? '').split('\n')[0]);
  }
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
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };

await send('Runtime.enable');

const pages = [
  ['首页', '/', '门店设计'],
  ['模型页', '/?page=model&store=' + encodeURIComponent('长沙黄兴广场沃尔玛侧街店') + '&edit', '布局编辑'],
  ['平面图', '/?page=plan&store=' + encodeURIComponent('长沙黄兴广场沃尔玛侧街店'), '二维平面设计'],
  ['组件库', '/?page=catalog', '门店组件库'],
  ['产品库', '/?page=products', '产品组件库'],
];

for (const [name, path, expect] of pages) {
  errors.length = 0;
  await send('Page.navigate', {url: BASE + path});
  await sleep(4200);
  const info = await evalJs(`JSON.stringify({
    children: document.getElementById('app')?.children.length ?? 0,
    text: (document.getElementById('app')?.innerText ?? '').slice(0, 200),
  })`).then(JSON.parse).catch(() => ({children: 0, text: ''}));
  check(`${name}渲染成功`, info.children > 0 && info.text.includes(expect),
    `children=${info.children}`);
  check(`${name}无 JS 异常`, errors.length === 0, errors[0] ?? '');
}

check('每个页面模块都 import 了样式表', unstyled.length === 0, unstyled.join(', '));

// 组件库缩略图：缩略图引擎在 src/lib/thumbnails.ts，重构后必须仍能出图
await send('Page.navigate', {url: BASE + '/?page=catalog'});
await sleep(2500);
// 样式真的生效：#catalog 必须是 catalog.css 给的网格列表，而不是浏览器默认的圆点列表
const catalogStyle = await evalJs(`JSON.stringify({
  display: getComputedStyle(document.querySelector('#catalog') ?? document.body).display,
  listStyle: getComputedStyle(document.querySelector('#catalog') ?? document.body).listStyleType,
})`).then(JSON.parse).catch(() => ({display: '', listStyle: ''}));
check('组件库样式生效', catalogStyle.display === 'grid' && catalogStyle.listStyle === 'none',
  `#catalog display=${catalogStyle.display} list-style=${catalogStyle.listStyle}`);
for (let i = 0; i < 3; i++) {
  await evalJs(`document.querySelectorAll('.component-card')[${i}]?.scrollIntoView({block:'center'})`);
  await sleep(2800);
}
const thumbs = await evalJs(`JSON.stringify({
  cards: document.querySelectorAll('.component-card').length,
  images: [...document.querySelectorAll('.card-preview img')].filter(img => img.src.startsWith('data:image/png')).length,
  failed: [...document.querySelectorAll('.card-preview span')].filter(s => s.textContent.includes('暂不可用')).length,
})`).then(JSON.parse);
check('组件库缩略图能生成', thumbs.images >= 3 && thumbs.failed === 0,
  `${thumbs.images}/${thumbs.cards} 张，失败 ${thumbs.failed}`);

// 组件详情与交互预览曾因缺少 import（useRef/previewUrl/useState）而崩溃，回归必须覆盖到
await send('Page.navigate', {url: BASE + '/?page=catalog'});
await sleep(3000);
errors.length = 0;
const opened = await evalJs(`(() => {
  const card = document.querySelector('.component-card .component-name');
  if (!card) return 'no-card';
  card.click();
  return 'clicked';
})()`);
await sleep(2500);
const detail = await evalJs(`JSON.stringify({
  dialog: Boolean(document.querySelector('dialog[open]')),
  text: (document.body.innerText || '').includes('配色'),
})`).then(JSON.parse).catch(() => ({dialog: false, text: false}));
check('组件详情能打开', opened === 'clicked' && detail.dialog,
  `card=${opened} dialog=${detail.dialog}`);
check('组件详情无 JS 异常', errors.length === 0, errors[0] ?? '');

const failed = results.filter(ok => !ok).length;
console.log(`\n结果：${results.length - failed}/${results.length} 通过`);
if (failed) { console.log('存在失败断言'); process.exitCode = 1; }
ws.close();
