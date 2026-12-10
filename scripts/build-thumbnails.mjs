// 生成列表卡片用的静态缩略图（WebP）：门店 / 组件 / 商品。
//
// 列表卡片不能挂实时 3D（一屏十几张卡等于十几个 WebGPU 上下文），
// 但用户仍要看到"长什么样"，所以在构建前用无头 Chrome 把预览页截成静态图，
// 列表只加载 <img>。图片是派生产物，改数据后重跑本脚本即可。
//
// 用法：
//   node scripts/build-thumbnails.mjs                 # 默认连 http://localhost:5199
//   BASE_URL=http://localhost:5200 node scripts/build-thumbnails.mjs
//   node scripts/build-thumbnails.mjs --only components
//
// 前置：另开一个 dev/preview 服务（脚本不负责起服务），并有一个可用的 Chrome。
import {mkdir, writeFile, readdir, unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = resolve(ROOT, 'data/thumbnails');
const BASE = process.env.BASE_URL ?? 'http://localhost:5199';
const CDP_PORT = Number(process.env.CDP_PORT ?? 9333);
// 卡片预览区是 16:10，这里按 2 倍图截，缩放到小卡也清晰。
const WIDTH = 640;
const HEIGHT = 400;

const only = (() => {
  const index = process.argv.indexOf('--only');
  return index > 0 ? process.argv[index + 1] : null;
})();

// 与 src/domain/products/productModelOptions.ts 的 modelIds 保持一致：
// 只有这些商品有 3D 模型可截。
const MODEL_IDS = new Set(['bagged-stinky-tofu', 'packaged-sauce-duck', 'chili-sauce', 'fruit-wine-gift']);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));

async function cdpTargets() {
  const response = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  return response.json();
}

async function newPage() {
  const page = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, {method: 'PUT'})).json();
  return page;
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message.result ?? message.error);
      pending.delete(message.id);
    }
  };
  return {
    send(method, params = {}) {
      const id = ++seq;
      ws.send(JSON.stringify({id, method, params}));
      return new Promise(resolve => pending.set(id, resolve));
    },
    close() { ws.close(); },
  };
}

/** 打开一个预览页，等画布真正出画面，再截成 WebP。 */
async function capture(client, url, file) {
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride',
    {width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false});
  await client.send('Page.navigate', {url});
  // 先等 canvas 出现且有尺寸（渲染器初始化完成），再等几帧让模型与贴图就位。
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    const probe = await client.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const canvas = document.querySelector('canvas');
        if (!canvas || !canvas.width) return 0;
        const text = document.body.innerText || '';
        return text.includes('无法') || text.includes('失败') ? -1 : canvas.width;
      })()`,
    });
    const value = probe.result?.value;
    if (value === -1) throw new Error('预览页报错：' + url);
    if (value > 0) { ready = true; break; }
    await sleep(250);
  }
  if (!ready) throw new Error('预览页 30s 内没画出画面：' + url);
  await sleep(1200);
  const shot = await client.send('Page.captureScreenshot', {format: 'webp', quality: 82});
  await writeFile(resolve(OUT, file), Buffer.from(shot.data, 'base64'));
  return Buffer.from(shot.data, 'base64').length;
}

async function main() {
  await mkdir(OUT, {recursive: true});
  const index = await readJson(resolve(ROOT, 'data/snapshot/index.json'));
  const components = await readJson(resolve(ROOT, 'data/snapshot/components.json'));
  const products = await readJson(resolve(ROOT, 'data/snapshot/products.json'));
  const previewStore = index.stores[0]?.name;

  const jobs = [];
  if (!only || only === 'stores') {
    for (const store of index.stores) {
      jobs.push({
        file: store.file.replace(/\.json$/, '.webp'),
        url: `${BASE}/?page=model&store=${encodeURIComponent(store.name)}&store-preview`,
        label: `门店 ${store.name}`,
      });
    }
  }
  if (!only || only === 'components') {
    for (const component of components) {
      jobs.push({
        file: `component-${component.id}.webp`,
        url: `${BASE}/?page=model&store=${encodeURIComponent(previewStore)}&component-preview=${encodeURIComponent(component.id)}`,
        label: `组件 ${component.id}`,
      });
    }
  }
  if (!only || only === 'products') {
    // 没有 3D 模型的商品没有可截的东西：留空让卡片回退到文字信息。
    for (const product of products.filter(item => MODEL_IDS.has(item.id))) {
      jobs.push({
        file: `product-${product.id}.webp`,
        url: `${BASE}/?page=products&product-preview=${encodeURIComponent(product.id)}`,
        label: `商品 ${product.id}`,
      });
    }
  }

  const page = await newPage();
  const client = await connect(page.webSocketDebuggerUrl);
  let bytes = 0;
  const done = new Set();
  try {
    for (const job of jobs) {
      try {
        bytes += await capture(client, job.url, job.file);
        done.add(job.file);
        console.log(`✓ ${job.label} → ${job.file}`);
      } catch (error) {
        console.warn(`✗ ${job.label}：${error.message}`);
      }
    }
  } finally {
    client.close();
    await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${page.id}`).catch(() => {});
  }

  // 清掉已经不存在的对象的旧图，避免卡片引用到过期缩略图。
  // 注意：--only 只生成一类，不能把其他类的图当过期删掉。
  const kinds = only ? [only] : ['stores', 'components', 'products'];
  const belongsToKind = file => kinds.some(kind => (
    kind === 'stores' ? /^store-\d+\.webp$/.test(file)
      : kind === 'components' ? file.startsWith('component-')
        : file.startsWith('product-')));
  for (const file of await readdir(OUT)) {
    if (!file.endsWith('.webp')) continue;
    if (!belongsToKind(file)) continue;
    if (!done.has(file)) await unlink(resolve(OUT, file));
  }
  console.log(`\n共 ${done.size}/${jobs.length} 张，${(bytes / 1024).toFixed(0)}KB`);
  if (done.size !== jobs.length) process.exitCode = 1;
}

await main();
