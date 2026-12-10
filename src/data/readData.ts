import {validateFinishPreset} from './colorScheme';

// sql.js 必须懒加载：wasm 有 688KB，只读页面用快照就够了，
// 模块一加载就 init 等于无条件把它拖进首屏。
let sqlitePromise;

function loadSqlJs() {
  sqlitePromise ??= loadScript(new URL('./vendor/sql-wasm.js', import.meta.url))
    .then(() => globalThis.initSqlJs({
      locateFile: () => new URL('./vendor/sql-wasm.wasm', import.meta.url).href,
    }));
  return sqlitePromise;
}

let loadedBytes;

// 只读快照：与 sql.js 并行请求，谁先到都能用。
// 快照是 SQLite 的派生产物（见 scripts/build-data-snapshot.mjs），
// 没有本地草稿时用它出首屏，省掉 688KB 的 wasm 下载。
const snapshotUrl = new URL('../../data/store-design.snapshot.json', import.meta.url);
let snapshotPromise;

function loadSnapshot() {
  snapshotPromise ??= fetch(snapshotUrl)
    .then(response => (response.ok ? response.json() : null))
    .catch(error => {
      console.warn('只读快照不可用，回退到 SQLite。', error);
      return null;
    });
  return snapshotPromise;
}

async function openDatabase() {
  const response = await fetch(new URL('../../data/store-design.sqlite', import.meta.url));
  if (!response.ok) throw new Error('SQLite HTTP ' + response.status);
  const SQL = await loadSqlJs();
  loadedBytes = new Uint8Array(await response.arrayBuffer());
  const database = new SQL.Database(loadedBytes);
  database.run('PRAGMA query_only = ON');
  return database;
}

function rows(database, sql, params = []) {
  return database.exec(sql, params)[0]?.values ?? [];
}

export function showDataError(error) {
  console.error(error);
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = '无法读取 SQLite 数据。请通过网站地址打开页面并刷新重试。';
  document.body.prepend(message);
}

export async function listStores() {
  const snapshot = await loadSnapshot();
  if (snapshot) return snapshot.stores.map(store => store.name);
  const database = await openDatabase();
  try {
    return rows(database, 'SELECT name FROM stores ORDER BY name').map(([name]) => name);
  } finally {
    database.close();
  }
}

// 商品清单存在 products 表里，不再写在 JS 里。
export async function loadProducts() {
  const snapshot = await loadSnapshot();
  if (snapshot) return snapshot.products;
  const database = await openDatabase();
  return rows(database,
    'SELECT id, name, category, form FROM products ORDER BY position, rowid')
    .map(([id, name, category, form]) => ({id, name, category, form}));
}

// 组件语义（底标高、是否参与碰撞、是否墙面饰面）跟组件记录走，不再用 kind 字符串在代码里枚举。
const COMPONENT_QUERY =
  'SELECT data, base_elevation, collision, wall_finish FROM components ORDER BY position';

const parseComponent = ([data, baseElevation, collision, wallFinish]) => ({
  ...JSON.parse(data),
  baseElevation: Number(baseElevation) || 0,
  collision: Number(collision) !== 0,
  wallFinish: Number(wallFinish) !== 0,
});

import type {ComponentRecord, DesignData, FinishPreset, Product, StoreLayout} from '../types';

/** 用只读快照拼出与 loadDesign 相同的结果；快照缺字段时返回 null。 */
function designFromSnapshot(snapshot, storeName?: string): DesignData | null {
  if (!Array.isArray(snapshot?.stores) || !Array.isArray(snapshot?.components)) return null;
  const storeData = storeName
    ? (() => {
      const store = snapshot.stores.find(item => item.name === storeName);
      if (!store) return undefined;
      return {...store.layout, fixtures: snapshot.fixtures?.[storeName] ?? []};
    })()
    : undefined;
  return {
    previewStore: snapshot.stores[0]?.name,
    componentCatalog: snapshot.components,
    componentUsage: snapshot.usage ?? {},
    storeData,
    finishPresets: (snapshot.presets ?? []).map(validateFinishPreset),
  };
}

export async function loadDesign(storeName?: string): Promise<DesignData> {
  // 没有本地草稿时用快照出首屏：不必等 688KB 的 wasm 和 sqlite。
  // 有草稿必须以 sql.js 读草稿库，否则会看不到未发布的改动。
  if (!readDraft()) {
    const snapshot = await loadSnapshot();
    const design = snapshot && designFromSnapshot(snapshot, storeName);
    if (design) return design;
  }
  return loadDesignFromSqlite(storeName);
}

async function loadDesignFromSqlite(storeName?: string): Promise<DesignData> {
  const database = await openDatabase();
  try {
    const previewStore = rows(database, 'SELECT name FROM stores ORDER BY name LIMIT 1')[0]?.[0];
    let componentCatalog = rows(database, COMPONENT_QUERY).map(parseComponent);
    let finishPresets = readFinishPresets(database);
    let draftFixtures = null;
    let draftUsage = null;
    const readUsage = source => {
      const usage = {};
      for (const [id, store, placements] of rows(source,
        'SELECT component_id, store, placements FROM component_usage ORDER BY rowid')) {
        (usage[id] ??= {})[store] = JSON.parse(placements);
      }
      return usage;
    };
    const draft = readDraft();
    if (draft?.base === base64(loadedBytes)) {
      const SQL = await loadSqlJs();
      const draftDatabase = new SQL.Database(decode(draft.content));
      try {
        if (!storeName) {
          componentCatalog = rows(draftDatabase, COMPONENT_QUERY).map(parseComponent);
        }
        const draftPresets = readFinishPresets(draftDatabase);
        if (draftPresets.length) finishPresets = draftPresets;
        if (storeName) {
          draftFixtures = rows(draftDatabase,
            'SELECT data FROM fixtures WHERE store = ? ORDER BY position', [storeName])
            .map(([data]) => JSON.parse(data));
        }
        draftUsage = readUsage(draftDatabase);
      } finally {
        draftDatabase.close();
      }
    }
    const componentUsage = {};
    Object.assign(componentUsage, readUsage(database));
    if (draftUsage) Object.assign(componentUsage, draftUsage);
    let storeData;
    if (storeName) {
      const [[layout]] = rows(database, 'SELECT layout FROM stores WHERE name = ?', [storeName]);
      storeData = JSON.parse(layout);
      storeData.fixtures = draftFixtures ?? rows(database,
        'SELECT data FROM fixtures WHERE store = ? ORDER BY position', [storeName])
        .map(([data]) => JSON.parse(data));
    }
    return {previewStore, componentCatalog, componentUsage, storeData, finishPresets};
  } finally {
    database.close();
  }
}

function readFinishPresets(database) {
  return rows(database, 'SELECT data FROM finish_presets ORDER BY position, id')
    .map(([data]) => validateFinishPreset(JSON.parse(data)));
}

const githubFile = 'https://api.github.com/repos/helloxmz/changsha-techan-store-pages/contents/'
  + ['数据', 'store-design.sqlite'].map(encodeURIComponent).join('/');

function base64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

async function githubRequest(response) {
  if (response.ok) return response.json();
  if (response.status === 409 || response.status === 422) {
    throw new Error('GitHub 拒绝了这次提交。请检查分支规则，或在 Pages 发布最新版本后刷新再试。');
  }
  if ([401, 403, 404].includes(response.status)) {
    throw new Error('无法访问 GitHub 上的数据库。请检查令牌权限、仓库文件和分支规则。');
  }
  throw new Error('GitHub 请求失败（HTTP ' + response.status + '）。');
}

const draftKey = 'changsha-store:database-draft';
const decode = encoded => Uint8Array.from(atob(encoded), char => char.charCodeAt(0));

export function readDraft() {
  try {
    return JSON.parse(localStorage.getItem(draftKey) || 'null');
  } catch {
    return null;
  }
}

/** 读取可能走了快照，此时还没拉过 sqlite；写入前必须先补齐原始字节。 */
async function ensureLoadedBytes() {
  if (loadedBytes) return;
  const database = await openDatabase();
  database.close();
}

async function updateDraft(update) {
  await ensureLoadedBytes();
  const SQL = await loadSqlJs();
  const existing = readDraft();
  const base = base64(loadedBytes);
  if (existing && existing.base !== base) {
    throw new Error('已有草稿基于旧版数据库，请先在首页处理该草稿。');
  }
  const database = new SQL.Database(existing ? decode(existing.content) : loadedBytes);
  try {
    update(database);
    localStorage.setItem(draftKey, JSON.stringify({base, content:base64(database.export())}));
  } finally {
    database.close();
  }
}

export function saveComponentDraft(id, style) {
  return updateDraft(database => {
    database.run("UPDATE components SET data = json_set(data, '$.style', json(?)) WHERE id = ?",
      [JSON.stringify(style), id]);
    if (database.getRowsModified() !== 1) throw new Error('数据库里找不到该组件。');
  });
}

export function saveFixturesDraft(store, fixtures) {
  return updateDraft(database => {
    database.run('DELETE FROM fixtures WHERE store = ?', [store]);
    const statement = database.prepare('INSERT INTO fixtures (store, position, data) VALUES (?, ?, ?)');
    try {
      fixtures.forEach((fixture, index) => statement.run([store, index, JSON.stringify(fixture)]));
    } finally {
      statement.free();
    }
    // 组件用量随摆放一起更新，组件库里的“用在哪些门店”才是准的。
    const known = new Set(rows(database, 'SELECT id FROM components').map(([id]) => id));
    const byComponent = new Map();
    for (const fixture of fixtures) {
      const componentId = fixture.componentId;
      if (!componentId || !known.has(componentId)) continue;
      const names = byComponent.get(componentId) ?? [];
      names.push(fixture.name ?? fixture.id);
      byComponent.set(componentId, names);
    }
    database.run('DELETE FROM component_usage WHERE store = ?', [store]);
    const usage = database.prepare('INSERT INTO component_usage (component_id, store, placements) VALUES (?, ?, ?)');
    try {
      for (const [componentId, names] of byComponent) {
        usage.run([componentId, store, JSON.stringify(names)]);
      }
    } finally {
      usage.free();
    }
  });
}

export function saveFinishPresetDraft(value) {
  const preset = validateFinishPreset(value);
  return updateDraft(database => {
    database.run(`INSERT INTO finish_presets (id, position, data)
      VALUES (?, (SELECT coalesce(max(position), -1) + 1 FROM finish_presets), ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data`,
      [preset.style.id, JSON.stringify(preset)]);
  });
}

// 仅本地开发服务器可用：把当前草稿写回 data/store-design.sqlite。
export async function writeDatabaseFile() {
  if (!import.meta.env.DEV) throw new Error('只有本地开发服务器支持写入项目数据库。');
  await ensureLoadedBytes();
  const draft = readDraft();
  const usable = draft?.base === base64(loadedBytes);
  const bytes = usable ? decode(draft.content) : loadedBytes;
  const response = await fetch('/__write-database', {method: 'POST', body: bytes});
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `写入失败（HTTP ${response.status}）。`);
  loadedBytes = bytes;
  // 已经落到文件里，浏览器草稿没有继续存在的必要。
  discardDraft();
  return payload.bytes;
}

export function discardDraft() {
  localStorage.removeItem(draftKey);
}

async function validateDesign(bytes) {
  const SQL = await loadSqlJs();
  const database = new SQL.Database(bytes);
  try {
    if (rows(database, 'PRAGMA integrity_check')[0]?.[0] !== 'ok'
        || rows(database, 'PRAGMA foreign_key_check').length) {
      throw new Error('SQLite 完整性检查失败。');
    }
    rows(database, 'SELECT name, layout FROM stores');
    rows(database, 'SELECT store, position, data FROM fixtures');
    rows(database, 'SELECT id, position, data FROM components');
    rows(database, 'SELECT component_id, store, placements FROM component_usage');
    if (!readFinishPresets(database).length) throw new Error('数据库缺少配色方案。');
  } finally {
    database.close();
  }
}

export async function publishDatabase(token, file) {
  if (!file) await ensureLoadedBytes();
  const draft = file ? null : readDraft();
  const base = draft?.base ?? base64(loadedBytes);
  const bytes = file ? new Uint8Array(await file.arrayBuffer())
    : draft ? decode(draft.content) : loadedBytes;
  await validateDesign(bytes);
  const content = base64(bytes);
  const headers = {
    Accept:'application/vnd.github+json',
    Authorization:'Bearer ' + token,
  };
  const current = await githubRequest(await fetch(githubFile + '?ref=main', {headers, cache:'no-store'}));
  if (current.encoding !== 'base64' || typeof current.content !== 'string' || !current.sha) {
    throw new Error('无法核对 GitHub 上的数据库版本。');
  }
  const remote = current.content.replace(/\s/g, '');
  if (remote === content) {
    if (draft && readDraft()?.content === content) discardDraft();
    return null;
  }
  if (remote !== base) {
    throw new Error('GitHub 上的数据库与编辑时的版本不同。请等最新部署完成后刷新，再基于最新数据库编辑。');
  }
  const result = await githubRequest(await fetch(githubFile, {
    method:'PUT',
    headers:{...headers, 'Content-Type':'application/json'},
    body:JSON.stringify({message:'发布门店设计数据库', content, sha:current.sha, branch:'main'}),
  }));
  if (draft && readDraft()?.content === content) discardDraft();
  loadedBytes = bytes;
  return result.commit.sha;
}

export function loadScript(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.onload = resolve;
    script.onerror = () => reject(new Error('无法加载脚本 ' + url));
    document.head.append(script);
  });
}

// 界面偏好只是视角/配色/图层这几个字段，存 JSON 就够。
// 以前存成 sqlite，每次打开模型页都要因此下载 688KB 的 sql.js wasm，
// 把快照优化省下的首屏开销又花了回去。
const preferencesKey = 'changsha-store:preferences.json';
const legacyPreferencesKey = 'changsha-store:model-toolbar:v1';
const legacySqlitePreferencesKey = 'changsha-store:preferences.sqlite';

// 从旧 sqlite 存储里尽力捞出 JSON（sqlite 会把 TEXT 原样存在页里）。
// 只为迁移用一次，捞不到就丢弃，绝不为了迁移去加载 wasm。
function extractJsonObject(text, from) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = from; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return text.slice(from, i + 1);
  }
  return null;
}

function readLegacyPreferences() {
  try {
    const legacy = localStorage.getItem(legacyPreferencesKey);
    if (legacy) {
      localStorage.removeItem(legacyPreferencesKey);
      return JSON.parse(legacy);
    }
    const blob = localStorage.getItem(legacySqlitePreferencesKey);
    if (!blob) return undefined;
    const text = atob(blob);
    const at = text.indexOf('{"palette"');
    const json = at >= 0 ? extractJsonObject(text, at) : null;
    localStorage.removeItem(legacySqlitePreferencesKey);
    return json ? JSON.parse(json) : undefined;
  } catch {
    return undefined;
  }
}

export async function openPreferences() {
  let settings;
  try {
    const stored = localStorage.getItem(preferencesKey);
    settings = stored ? JSON.parse(stored) : readLegacyPreferences();
  } catch {
    // 存储不可用或内容损坏时用默认值。
  }
  function save(value) {
    try {
      localStorage.setItem(preferencesKey, JSON.stringify(value));
    } catch {
      // 存储被禁用或写满时静默放弃。
    }
  }
  return { settings, save };
}
