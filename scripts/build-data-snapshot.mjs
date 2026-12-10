// 从 data/store-design.sqlite 生成只读快照：一个索引 + 每店一份。
//
// 为什么拆：快照是 SQLite 的派生产物，唯一用途是让首屏不必下载 688KB 的
// sql.js wasm。但整库一份 JSON 会随门店数线性增长，且所有访客都要下。
// 拆成「全局索引（组件/商品/配色/门店清单）+ 每店一份（layout/fixtures/usage）」
// 后，打开某家店只下载那一家，访客开销与门店总数解耦。
//
// 约束：快照只是派生产物，永远不是数据来源。
// - 每次构建、开发服务器启动、以及写回数据库之后都会重新生成。
// - 只有"没有本地草稿时"的读取走快照；写入与发布仍走 sql.js + sqlite。
import {DatabaseSync} from 'node:sqlite';
import {readFile, writeFile, readdir, unlink, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

// 用 fileURLToPath 而不是 URL.pathname：pathname 是百分号编码的，
// 仓库路径含中文（如「长沙特产店」）时会变成 %E9%95%BF… 导致 ENOENT。
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const DATABASE = resolve(ROOT, 'data/store-design.sqlite');
export const SNAPSHOT_DIR = resolve(ROOT, 'data/snapshot');
export const SNAPSHOT_INDEX = resolve(SNAPSHOT_DIR, 'index.json');

/** 库指纹：草稿用它判断"我基于哪一版数据库改的"。 */
function hashBytes(bytes) {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 12);
}

export function buildSnapshot(databasePath = DATABASE, bytes) {
  const database = new DatabaseSync(databasePath, {readOnly: true});
  try {
    const all = (sql, ...params) => database.prepare(sql).all(...params);
    // 索引只留「门店清单 + 库指纹」：首页和任何门店页都要它，但它不该随数据变大。
    const index = {
      version: 3,
      dbHash: bytes ? hashBytes(bytes) : '',
      stores: [],
    };
    const common = {
      // 字段语义与 src/data/readData.ts 的 parseComponent 保持一致
      components: all('SELECT data, base_elevation, collision, wall_finish FROM components ORDER BY position')
        .map(row => ({
          ...JSON.parse(row.data),
          baseElevation: Number(row.base_elevation) || 0,
          collision: Number(row.collision) !== 0,
          wallFinish: Number(row.wall_finish) !== 0,
        })),
      presets: all('SELECT data FROM finish_presets ORDER BY position, id').map(row => JSON.parse(row.data)),
      products: all('SELECT id, name, category, form FROM products ORDER BY position, rowid'),
      // 跨店用量只有构件名：只有组件库页需要，单独一个文件。
      usage: {},
    };
    const known = new Set(common.components.map(component => component.id));
    const stores = {};
    all('SELECT name, layout FROM stores ORDER BY name').forEach((row, position) => {
      const file = `store-${position + 1}.json`;
      const fixtures = all('SELECT data FROM fixtures WHERE store = ? ORDER BY position', row.name)
        .map(item => JSON.parse(item.data));
      stores[file] = {layout: JSON.parse(row.layout), fixtures};
      index.stores.push({name: row.name, file, fixtures: fixtures.length});
      for (const fixture of fixtures) {
        if (!fixture.componentId || !known.has(fixture.componentId)) continue;
        ((common.usage[fixture.componentId] ??= {})[row.name] ??= []).push(fixture.name ?? fixture.id);
      }
    });
    return {index, common, stores};
  } finally {
    database.close();
  }
}

/** 重新生成快照文件（索引 + 每店一份，并清掉不再使用的旧分片）。 */
export async function writeSnapshot(databasePath = DATABASE, dir = SNAPSHOT_DIR) {
  const bytes = new Uint8Array(await readFile(databasePath));
  const {index, common, stores} = buildSnapshot(databasePath, bytes);
  await mkdir(dir, {recursive: true});
  let written = 0;
  const write = async (file, payload) => {
    const json = JSON.stringify(payload);
    await writeFile(resolve(dir, file), json);
    written += json.length;
  };
  // 公共定义按页面需要各自成文件：门店页不必为商品/跨店用量买单。
  for (const [key, payload] of Object.entries(common)) await write(`${key}.json`, payload);
  for (const [file, payload] of Object.entries(stores)) await write(file, payload);
  await write('index.json', index);
  // 门店删掉后残留的分片要清掉，否则会一直躺在 dist 里。
  const keep = new Set(['index.json',
    ...Object.keys(common).map(key => `${key}.json`), ...Object.keys(stores)]);
  for (const file of await readdir(dir)) {
    if (!keep.has(file)) await unlink(resolve(dir, file));
  }
  return written;
}

/** 数据库变了就重新生成；失败只告警，不阻塞构建或开发。 */
export async function refreshSnapshot(reason) {
  try {
    const bytes = await writeSnapshot();
    console.log(`[store-data] 快照已更新（${reason}）：${(bytes / 1024).toFixed(1)} KB`);
  } catch (error) {
    console.warn(`[store-data] 快照生成失败（${reason}）：${error.message}`);
  }
}

// 直接执行时生成一次：node scripts/build-data-snapshot.mjs
if (process.argv[1] && import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href) {
  await refreshSnapshot('命令行');
  // 生成后核对一遍，避免写出解析不了的 JSON
  JSON.parse(await readFile(SNAPSHOT_INDEX, 'utf8'));
}
