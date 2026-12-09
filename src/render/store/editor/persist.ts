// 布局落盘：把内存里的 fixtures 序列化回可写库的形状，并写入 SQLite 草稿。
import {saveFixturesDraft} from '../../../data/readData';

export function createFixtureStore({storeData}) {
  const round = value => Math.round(value * 100) / 100;

  // 只写回原有或被编辑过的键（rawKeys），避免把组件标准规格固化进明细。
  function serialize() {
    return storeData.fixtures.filter(f => !f.removed).map(f => {
      const out: Record<string, unknown> = {};
      for (const key of f.rawKeys ?? []) {
        if (key === 'x' || key === 'y' || f[key] === undefined) continue;
        out[key] = f[key];
      }
      out.x = round(f.x);
      out.y = round(f.y);
      if (Number(f.rot)) out.rot = Number(f.rot);
      return out;
    });
  }

  async function save(storeName) {
    if (!storeName) throw new Error('缺少门店名称，无法保存布局。');
    await saveFixturesDraft(storeName, serialize());
  }

  return {serialize, save};
}
