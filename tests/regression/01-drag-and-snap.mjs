// 用 CDP 驱动无头 Chrome，实测拖动、旋转、新增、保存与刷新还原。
const PORT = Number(process.env.CDP_PORT ?? 9333);
const BASE = process.env.BASE_URL ?? 'http://localhost:5174';
const TARGET = process.argv[2];
// 本店数据的基线计数：改动门店构件/组件时同步这两个数。
// 27 = 原 22 条 + 招牌板 1 + 礼品盒 4；17 = 原 15 个组件 + 招牌 + 礼品盒。
const BASE_FIXTURES = 27;
const BASE_CATALOG = 17;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find(t => t.type === 'page' && (t.url.includes('page=model') || decodeURI(t.url).includes('模型.html')));
      if (page) return page;
    } catch {}
    await sleep(300);
  }
  throw new Error('找不到页面目标');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = e => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.pending.has(msg.id)) {
        const {resolve, reject} = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method) this.events.push(msg);
    };
  }
  ready() {
    return new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({id, method, params}));
    return new Promise((resolve, reject) => this.pending.set(id, {resolve, reject}));
  }
  async eval(expression, awaitPromise = false) {
    const res = await this.send('Runtime.evaluate', {
      expression, awaitPromise, returnByValue: true, userGesture: true,
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' ' + JSON.stringify(res.exceptionDetails.exception?.description ?? ''));
    return res.result.value;
  }
  mouse(type, x, y, extra = {}) {
    return this.send('Input.dispatchMouseEvent', {
      type, x, y, button: 'left', clickCount: 1, ...extra,
    });
  }
}

const log = (...args) => console.log(...args);
const results = [];
function check(name, ok, detail = '') {
  results.push({name, ok});
  log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}

const page = await findTarget();
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.ready();
await cdp.send('Runtime.enable');
await cdp.send('Page.enable');

// 清空历史草稿，保证从数据库原始状态开始
await cdp.eval('localStorage.clear()');
await cdp.send('Page.reload', {ignoreCache: true});
await sleep(800);

// 等待场景就绪
let ready = false;
for (let i = 0; i < 80; i++) {
  ready = await cdp.eval('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false);
  if (ready) break;
  await sleep(250);
}
check('场景就绪', ready);

const snapshot = () => cdp.eval('JSON.stringify(window.__storeEditor.getSnapshot())').then(JSON.parse);
let state = await snapshot();
check('编辑模式开启', state.editing === true);
check('构件列表已填充', state.fixtures.length === BASE_FIXTURES, `实际 ${state.fixtures.length}`);
check('组件库已加载', state.catalog.length === BASE_CATALOG, `实际 ${state.catalog.length}`);
check('画布已挂载', await cdp.eval('Boolean(document.querySelector("#viewport canvas"))'));

// ── 拖动 ───────────────────────────────────────────────
const candidates = ['04', '05', '06', '09B', '07', '02', '10'];
let target = null;
let screen = null;
for (const id of candidates) {
  const p = await cdp.eval(`JSON.stringify(window.__storeEditor.actions.debugProject(${JSON.stringify(id)}))`).then(v => JSON.parse(v));
  if (p?.visible && p.x > 40 && p.y > 40) {
    target = id;
    screen = p;
    break;
  }
}
check('找到可拖动目标', Boolean(target), target ?? '无');

if (target) {
  const before = state.fixtures.find(f => f.id === target);
  let after = before;
  const moves = [[70, 12], [-70, -12], [12, 70], [-12, -70]];
  let used = null;
  for (const [dx, dy] of moves) {
    await cdp.mouse('mousePressed', screen.x, screen.y, {buttons: 1});
    await sleep(50);
    await cdp.mouse('mouseMoved', screen.x + dx / 2, screen.y + dy / 2, {buttons: 1});
    await sleep(50);
    await cdp.mouse('mouseMoved', screen.x + dx, screen.y + dy, {buttons: 1});
    await sleep(70);
    await cdp.mouse('mouseReleased', screen.x + dx, screen.y + dy, {buttons: 0});
    await sleep(180);
    state = await snapshot();
    const candidate = state.fixtures.find(f => f.id === target);
    if (Math.hypot(candidate.x - before.x, candidate.y - before.y) > 20) { after = candidate; used = [dx, dy]; break; }
  }
  check('拖动改变平面位置', Boolean(used), used ? `${target}: ${before.x.toFixed(0)},${before.y.toFixed(0)} → ${after.x.toFixed(0)},${after.y.toFixed(0)}` : '四个方向都被边界拒绝');
  const center = {x: after.x + after.w / 2, y: after.y + after.d / 2};
  // 平面 1 单位 ≈ 3.93 mm（x）/ 3.73 mm（y），换算成毫米再判断网格
  const MM_X = 1000 / 254.73684210526318;
  const MM_Y = 1000 / 268;
  const offGrid = (v, mm) => { const g = v * mm; return Math.min(g % 10, 10 - (g % 10)); };
  check('松手吸附 10 mm', offGrid(center.x, 1 / MM_X) <= 5.01 && offGrid(center.y, 1 / MM_Y) <= 5.01,
    `中心 ${(center.x * MM_X).toFixed(1)},${(center.y * MM_Y).toFixed(1)} mm`);
  check('拖动后选中该构件', state.selectedFixture?.id === target);
  check('拖动标记未保存', state.layoutDirty === true);

  // 连续小步拖动：不管命中哪个构件，都不能出界、不能重叠
  const midScreen = await cdp.eval(`window.__storeEditor.actions.debugProject('07')`);
  await cdp.mouse('mousePressed', midScreen.x, midScreen.y, {buttons: 1});
  await sleep(80);
  const draggedId = (await snapshot()).selectedFixture?.id;
  const startPos = (await snapshot()).fixtures.find(f => f.id === draggedId);
  for (let step = 1; step <= 12; step++) {
    await cdp.mouse('mouseMoved', midScreen.x + step * 24, midScreen.y, {buttons: 1});
    await sleep(30);
  }
  await cdp.mouse('mouseReleased', midScreen.x + 288, midScreen.y, {buttons: 0});
  await sleep(260);
  state = await snapshot();
  const pushed = state.fixtures.find(f => f.id === draggedId);
  const insideX = pushed.x >= 90 - 1 && pushed.x + pushed.w <= 1058 + 1;
  const overlaps = await cdp.eval('JSON.stringify(window.__storeEditor.actions.debugOverlaps())');
  check('连续拖动后不出界且不重叠', Boolean(draggedId) && insideX && overlaps === '[]',
    `${draggedId} x ${startPos.x.toFixed(0)} → ${pushed.x.toFixed(0)}，右边缘 ${(pushed.x + pushed.w).toFixed(0)} ≤ 1058，重叠 ${overlaps}，消息「${state.message}」`);

  // 方向键微调 50 mm
  await cdp.eval(`window.__storeEditor.actions.selectFixture(${JSON.stringify(target)})`);
  const preKey = (await snapshot()).fixtures.find(f => f.id === target);
  await cdp.eval(`document.querySelector('#viewport canvas').focus?.(); window.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}))`);
  await sleep(150);
  const postKey = (await snapshot()).fixtures.find(f => f.id === target);
  const deltaMm = Math.abs(postKey.x - preKey.x) * MM_X;
  check('方向键微调 50 mm', Math.abs(deltaMm - 50) < 1, `${deltaMm.toFixed(1)} mm`);

  // 悬停光标
  const hov = await cdp.eval(`window.__storeEditor.actions.debugProject('09B')`);
  await cdp.mouse('mouseMoved', hov.x, hov.y, {buttons: 0});
  await sleep(220);
  check('悬停构件显示抓手光标', (await cdp.eval(`document.querySelector('#viewport canvas').style.cursor`)) === 'grab',
    await cdp.eval(`document.querySelector('#viewport canvas').style.cursor`));

  // 面板读数用墙面距离
  const fieldValues = await cdp.eval(`JSON.stringify([...document.querySelectorAll('.editor-fields input')].map(i => i.value))`);
  const fields = JSON.parse(fieldValues);
  check('面板可按数值定位', fields.length >= 3
    && /^\d+\.\d{2}$/.test(fields[0]) && /^\d+\.\d{2}$/.test(fields[1])
    && /^\d+$/.test(fields[2]),
    `距墙 ${fields[0]} / ${fields[1]}，朝向 ${fields[2]}°`);
  const sizeText = await cdp.eval(`document.querySelector('.editor-meta')?.textContent ?? ''`);
  check('面板显示占位尺寸', sizeText.includes('占位'), sizeText.replace(/\s+/g, ' ').slice(0, 40));

  // ── 旋转 ──────────────────────────────────────────
  await cdp.eval(`window.__storeEditor.actions.rotateFixture(${JSON.stringify(target)}, 1)`);
  state = await snapshot();
  const rotated = state.fixtures.find(f => f.id === target);
  check('旋转 90°', rotated.rot === 90, `rot=${rotated.rot}`);

  // ── 新增 ──────────────────────────────────────────
  const added = await cdp.eval(`window.__storeEditor.actions.addFixture('side-table')`);
  state = await snapshot();
  check('新增构件', added === true && state.fixtures.length === BASE_FIXTURES + 1, `数量 ${state.fixtures.length}`);
  const addedFixture = state.fixtures.find(f => f.componentId === 'side-table' && f.id.startsWith('editor-'));

  // ── 删除 ──────────────────────────────────────────
  if (addedFixture) {
    await cdp.eval(`window.__storeEditor.actions.deleteFixture(${JSON.stringify(addedFixture.id)})`);
    state = await snapshot();
    check('删除构件', state.fixtures.length === BASE_FIXTURES, `数量 ${state.fixtures.length}`);
  }

  // 再新增一件，用于验证保存后刷新仍在
  await cdp.eval(`window.__storeEditor.actions.addFixture('side-table')`);

  // ── 保存 ──────────────────────────────────────────
  await cdp.eval('window.__storeEditor.actions.saveLayout()', true);
  await sleep(300);
  state = await snapshot();
  check('保存后清空未保存标记', state.layoutDirty === false);
  const draft = await cdp.eval('localStorage.getItem("changsha-store:database-draft") ? "yes" : "no"');
  check('草稿已写入 localStorage', draft === 'yes');

  const savedBefore = {target, x: state.fixtures.find(f => f.id === target).x, y: state.fixtures.find(f => f.id === target).y,
    count: state.fixtures.length, addedId: state.fixtures.at(-1).id};

  // ── 刷新还原 ───────────────────────────────────────
  await cdp.send('Page.reload', {ignoreCache: true});
  await sleep(1200);
  let reloaded = false;
  for (let i = 0; i < 80; i++) {
    reloaded = await cdp.eval('Boolean(window.__storeEditor?.getSnapshot().ready)').catch(() => false);
    if (reloaded) break;
    await sleep(250);
  }
  state = await snapshot();
  const restored = state.fixtures.find(f => f.id === savedBefore.target);
  check('刷新后场景就绪', reloaded);
  check('刷新后位置保持', Boolean(restored) && Math.abs(restored.x - savedBefore.x) < 1 && Math.abs(restored.y - savedBefore.y) < 1,
    restored ? `${restored.x},${restored.y}` : '构件丢失');
  check('刷新后朝向保持', restored?.rot === 90, `rot=${restored?.rot}`);
  check('刷新后新增构件仍在', state.fixtures.length === savedBefore.count, `${state.fixtures.length} vs ${savedBefore.count}`);
  check('刷新后未保存标记已清', state.layoutDirty === false);

  // ── 清理：丢弃测试草稿并退出 ─────────────────────────
  await cdp.eval('localStorage.removeItem("changsha-store:database-draft")');
}

const failed = results.filter(r => !r.ok);
log(`\n结果：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) { log('失败项：' + failed.map(f => f.name).join('、')); process.exitCode = 1; }
cdp.ws.close();
