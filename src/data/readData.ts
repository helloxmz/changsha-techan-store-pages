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

// 只读快照：索引 + 公共定义 + 每店一份，按页面实际需要分别加载。
// - index.json      门店清单 + 库指纹（132 字节级，任何页面都要）
// - components.json 组件定义（任何门店页都要：解析标准规格）
// - presets.json    配色方案（只有模型页要）
// - products.json   商品清单（只有产品库要）
// - usage.json      跨店用量（只有组件库要）
// - store-<n>.json  该店 layout + fixtures（只下你在看的那一家）
const snapshotFiles = import.meta.glob('../../data/snapshot/*.json', {
  query: '?url', import: 'default', eager: true,
}) as Record<string, string>;
let indexPath;
let indexPromise;

function snapshotUrl(file) {
  return snapshotFiles['../../data/snapshot/' + file] ?? null;
}

function readSnapshot(file) {
  const url = snapshotUrl(file);
  if (!url) return Promise.resolve(null);
  return fetch(url)
    .then(response => (response.ok ? response.json() : null))
    .catch(error => {
      console.warn(`只读快照 ${file} 不可用。`, error);
      return null;
    });
}

function loadIndex() {
  indexPromise ??= readSnapshot('index.json').then(index => {
    indexPath = index;
    return index;
  });
  return indexPromise;
}

const cache = new Map();
function loadPart(file) {
  if (!cache.has(file)) cache.set(file, readSnapshot(file));
  return cache.get(file);
}

const storePromises = new Map();

function loadStoreSnapshot(storeName) {
  if (!storeName) return Promise.resolve(null);
  if (!storePromises.has(storeName)) {
    const promise = loadIndex().then(index => {
      const entry = index?.stores?.find(store => store.name === storeName);
      return entry ? readSnapshot(entry.file) : null;
    });
    storePromises.set(storeName, promise);
  }
  return storePromises.get(storeName);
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

/** 门店清单（名称 + 分片名）：首页要用分片名找对应缩略图。 */
export async function listStoreEntries(): Promise<{name: string; file: string}[]> {
  const index = await loadIndex();
  if (index?.stores) return index.stores.map(store => ({name: store.name, file: store.file}));
  const database = await openDatabase();
  try {
    return rows(database, 'SELECT name FROM stores ORDER BY name').map(([name]) => ({name, file: ''}));
  } finally {
    database.close();
  }
}

export async function listStores() {
  const index = await loadIndex();
  if (index?.stores) return index.stores.map(store => store.name);
  const database = await openDatabase();
  try {
    return rows(database, 'SELECT name FROM stores ORDER BY name').map(([name]) => name);
  } finally {
    database.close();
  }
}

// 商品清单存在 products 表里，不再写在 JS 里。
export async function loadProducts() {
  const products = await loadPart('products.json');
  if (products) return products;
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

/** 按构件重算用量：形状与数据库里的 component_usage 一致（componentId → store → 构件名）。 */
function usageFor(storeName, fixtures, componentIds) {
  const usage = {};
  for (const fixture of fixtures) {
    if (!fixture.componentId || !componentIds.has(fixture.componentId)) continue;
    ((usage[fixture.componentId] ??= {})[storeName] ??= []).push(fixture.name ?? fixture.id);
  }
  return usage;
}

export interface LoadDesignOptions {
  /** 要不要配色方案：只有模型页需要（3.5KB），平面图不需要。 */
  presets?: boolean;
  /** 要不要跨店用量：只有组件库需要。 */
  usage?: boolean;
}

/** 用「索引 + 该店分片 + 公共定义 + 本地草稿补丁」拼出 DesignData；缺数据返回 null。 */
async function designFromSnapshot(storeName?: string, options: LoadDesignOptions = {}): Promise<DesignData | null> {
  const index = await loadIndex();
  if (!index?.stores) return null;
  const components = await loadPart('components.json');
  if (!Array.isArray(components)) return null;
  const wantPresets = options.presets ?? Boolean(storeName);
  const wantUsage = options.usage ?? !storeName;

  const previewStore = index.stores[0]?.name;
  const componentIds = new Set(components.map(component => component.id));
  const draft = readDraft();

  // 组件清单：草稿里的 style 覆盖叠上去，组件库与场景都读到最新样式。
  const componentCatalog = components.map(component => {
    const style = draft?.componentStyles?.[component.id];
    return style ? {...component, style: {...component.style, ...style}} : component;
  });

  let storeData;
  if (storeName) {
    const storeFile = await loadStoreSnapshot(storeName);
    if (!storeFile) return null;
    const patch = draft?.stores?.[storeName];
    storeData = {...storeFile.layout, fixtures: patch?.fixtures ?? storeFile.fixtures};
  }

  let componentUsage = {};
  if (wantUsage) {
    const usage = await loadPart('usage.json');
    componentUsage = {...(usage ?? {})};
    // 当前店有草稿时用草稿重算这一家，组件库里的"用在哪些门店"才准。
    const patch = storeName ? draft?.stores?.[storeName] : null;
    if (storeName && patch?.fixtures) {
      for (const perStore of Object.values(componentUsage)) {
        delete (perStore as Record<string, string[]>)[storeName];
      }
      Object.assign(componentUsage, usageFor(storeName, patch.fixtures, componentIds));
    }
  }

  let finishPresets: Record<string, unknown>[] = [];
  if (wantPresets) {
    const base = (await loadPart('presets.json')) ?? [];
    const presets = new Map(base.map(preset => [preset.style?.id, preset]));
    for (const preset of draft?.presets ?? []) presets.set(preset.style.id, preset);
    finishPresets = [...presets.values()].filter(Boolean).map(preset => validateFinishPreset(preset) as Record<string, unknown>);
  }

  return {
    previewStore,
    componentCatalog,
    componentUsage,
    storeData,
    finishPresets,
  };
}

export async function loadDesign(storeName?: string, options: LoadDesignOptions = {}): Promise<DesignData> {
  // 快照可用时走「索引 + 该店分片 + 需要的公共定义 + 草稿补丁」：
  // 不下载 sqlite，也不需要 688KB 的 wasm。
  const design = await designFromSnapshot(storeName, options).catch(error => {
    console.warn('只读快照不可用，回退到 SQLite。', error);
    return null;
  });
  if (design) return design;
  return loadDesignFromSqlite(storeName);
}

async function loadDesignFromSqlite(storeName?: string): Promise<DesignData> {
  const database = await openDatabase();
  try {
    const previewStore = rows(database, 'SELECT name FROM stores ORDER BY name LIMIT 1')[0]?.[0];
    const componentCatalog = rows(database, COMPONENT_QUERY).map(parseComponent);
    const finishPresets = readFinishPresets(database);
    const componentUsage = {};
    for (const [id, store, placements] of rows(database,
      'SELECT component_id, store, placements FROM component_usage ORDER BY rowid')) {
      (componentUsage[id] ??= {})[store] = JSON.parse(placements);
    }
    let storeData;
    if (storeName) {
      const [[layout]] = rows(database, 'SELECT layout FROM stores WHERE name = ?', [storeName]);
      if (layout) {
        storeData = JSON.parse(layout);
        storeData.fixtures = rows(database,
          'SELECT data FROM fixtures WHERE store = ? ORDER BY position', [storeName])
          .map(([data]) => JSON.parse(data));
      }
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

// 注意路径首段是 data（文件改名后旧的「数据/」会让发布 404）。
const githubFile = 'https://api.github.com/repos/helloxmz/changsha-techan-store-pages/contents/'
  + ['data', 'store-design.sqlite'].map(encodeURIComponent).join('/');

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

// 草稿 v2：增量 JSON，不再把整库 base64 存进 localStorage。
// v1 存的是 {base, content} 两个整库 base64（约库体积的 2.7 倍），
// 数据库到 1MB 左右就会撑爆 localStorage 配额，而且每次保存都要加载 wasm。
//
// 形状：
//   {version: 2, dbHash, stores: {店名: {fixtures}}, componentStyles: {组件ID: style}, presets: [...]}
// dbHash 对应快照索引里的 dbHash，用来判断草稿是不是基于旧库。
export function readDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (!draft) return null;
    if (draft.version !== 2) return null; // 旧的整库草稿不再支持（见 discardDraft 提示）
    return draft;
  } catch {
    return null;
  }
}

function writeDraft(draft) {
  const next = {
    version: 2,
    dbHash: draft.dbHash ?? indexPath?.dbHash ?? '',
    stores: draft.stores ?? {},
    componentStyles: draft.componentStyles ?? {},
    presets: draft.presets ?? [],
  };
  localStorage.setItem(draftKey, JSON.stringify(next));
  return next;
}

export function discardDraft() {
  localStorage.removeItem(draftKey);
}

/** 草稿是不是基于当前这版数据库；索引还没拿到时按"可用"处理。 */
export function draftIsStale() {
  const draft = readDraft();
  if (!draft?.dbHash || !indexPath?.dbHash) return false;
  return draft.dbHash !== indexPath.dbHash;
}

function assertDraftFresh(draft) {
  if (!draft) return;
  if (draft.dbHash && indexPath?.dbHash && draft.dbHash !== indexPath.dbHash) {
    throw new Error('已有草稿基于旧版数据库，请先在首页处理该草稿。');
  }
}

function mutateDraft(mutate) {
  const draft = readDraft() ?? {};
  mutate(draft);
  return writeDraft(draft);
}

export function saveFixturesDraft(store, fixtures) {
  return mutateDraft(draft => {
    assertDraftFresh(draft);
    draft.stores = {...(draft.stores ?? {}), [store]: {fixtures}};
  });
}

export function saveComponentDraft(id, style) {
  return mutateDraft(draft => {
    assertDraftFresh(draft);
    draft.componentStyles = {...(draft.componentStyles ?? {}), [id]: style};
  });
}

export function saveFinishPresetDraft(value) {
  const preset = validateFinishPreset(value);
  return mutateDraft(draft => {
    assertDraftFresh(draft);
    const presets = (draft.presets ?? []).filter(item => item.style?.id !== preset.style.id);
    presets.push(preset);
    draft.presets = presets;
  });
}

/** 补齐 sqlite 原始字节（只有写回/发布这类"需要整库"的路径才用）。 */
async function ensureLoadedBytes() {
  if (loadedBytes) return;
  const database = await openDatabase();
  database.close();
}

/**
 * 把「库 + 草稿增量」落成一份完整 sqlite 字节：写入项目数据库与发布都用它。
 * 这里才需要 sql.js，日常读写草稿完全不碰 wasm。
 */
export async function materializeDatabase() {
  await ensureLoadedBytes();
  const SQL = await loadSqlJs();
  const draft = readDraft();
  const database = new SQL.Database(loadedBytes);
  try {
    const known = new Set(rows(database, 'SELECT id FROM components').map(([id]) => id));
    for (const [store, patch] of Object.entries(draft?.stores ?? {})) {
      const fixtures = (patch as {fixtures?: any[]}).fixtures ?? [];
      database.run('DELETE FROM fixtures WHERE store = ?', [store]);
      const insert = database.prepare('INSERT INTO fixtures (store, position, data) VALUES (?, ?, ?)');
      try {
        fixtures.forEach((fixture, index) => insert.run([store, index, JSON.stringify(fixture)]));
      } finally {
        insert.free();
      }
      // 用量随摆放一起更新，组件库里的“用在哪些门店”才是准的。
      database.run('DELETE FROM component_usage WHERE store = ?', [store]);
      const usage = database.prepare('INSERT INTO component_usage (component_id, store, placements) VALUES (?, ?, ?)');
      try {
        const byComponent = new Map();
        for (const fixture of fixtures) {
          if (!fixture.componentId || !known.has(fixture.componentId)) continue;
          const names = byComponent.get(fixture.componentId) ?? [];
          names.push(fixture.name ?? fixture.id);
          byComponent.set(fixture.componentId, names);
        }
        for (const [componentId, names] of byComponent) {
          usage.run([componentId, store, JSON.stringify(names)]);
        }
      } finally {
        usage.free();
      }
    }
    for (const [id, style] of Object.entries(draft?.componentStyles ?? {})) {
      database.run("UPDATE components SET data = json_set(data, '$.style', json(?)) WHERE id = ?",
        [JSON.stringify(style), id]);
    }
    for (const preset of draft?.presets ?? []) {
      database.run(`INSERT INTO finish_presets (id, position, data)
        VALUES (?, (SELECT coalesce(max(position), -1) + 1 FROM finish_presets), ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data`,
        [preset.style.id, JSON.stringify(preset)]);
    }
    return database.export();
  } finally {
    database.close();
  }
}

// 仅本地开发服务器可用：把「库 + 草稿增量」写回 data/store-design.sqlite。
export async function writeDatabaseFile() {
  if (!import.meta.env.DEV) throw new Error('只有本地开发服务器支持写入项目数据库。');
  const bytes = await materializeDatabase();
  const response = await fetch('/__write-database', {method: 'POST', body: bytes});
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `写入失败（HTTP ${response.status}）。`);
  loadedBytes = bytes;
  // 已经落到文件里，浏览器草稿没有继续存在的必要。
  discardDraft();
  return payload.bytes;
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
  const draft = file ? null : readDraft();
  // 只有"没有草稿且用户没上传文件"时才可以直接用原始字节；
  // 草稿是增量 JSON，要先落到 sqlite 上再发布。
  const bytes = file
    ? new Uint8Array(await file.arrayBuffer())
    : draft ? await materializeDatabase() : await (async () => { await ensureLoadedBytes(); return loadedBytes; })();
  const base = base64(loadedBytes ?? bytes);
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
    // 远端已是这份内容：本地草稿的目的已经达成。
    if (draft) discardDraft();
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
  if (draft) discardDraft();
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
