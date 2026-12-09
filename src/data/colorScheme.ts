export const finishRoles = Object.freeze({
  floor: '#e8e2d3', wall: '#efe5d5', cabinetBody: '#946640',
  shelfWood: '#a77950', countertop: '#a97d56', cabinetDoor: '#254738',
  islandDoor: '#244639', trimWood: '#6d5743', wallPackage: '#b85d55',
  ceiling: '#e5d5bb', plasterWall: null, coolerGlass: null,
  displayBack: null, displayShelf: null, coolerBase: null,
  curedMeatBack: null, curedMeatRod: null, islandTop: null,
});

export const physicalFields = ['transmission', 'ior', 'thickness', 'clearcoat', 'clearcoatRoughness'];
export const finishFields = ['roughness', 'metalness', ...physicalFields];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function validateFinishPreset(value) {
  if (!isObject(value) || value.schemaVersion !== 1 || !isObject(value.style) || !isObject(value.materials)) {
    throw new Error('方案需要包含 schemaVersion: 1、style 和 materials。');
  }
  const {id, name, description} = value.style;
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)
      || typeof name !== 'string' || !name.trim() || name.length > 80
      || (description !== undefined && typeof description !== 'string')) {
    throw new Error('方案 ID 请使用小写字母、数字、下划线或短横线，并填写方案名称。');
  }
  if (id !== 'original' && !Object.keys(value.materials).length) throw new Error('请填写至少一个材质角色。');
  const materials = {};
  for (const [role, config] of Object.entries(value.materials)) {
    if (!Object.hasOwn(finishRoles, role) || !isObject(config)) throw new Error('未知材质角色：' + role);
    const baseColor = (config as Record<string, unknown>).baseColor;
    if (typeof baseColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(baseColor)) {
      throw new Error(role + ' 的 baseColor 必须是六位十六进制颜色。');
    }
    const material: Record<string, string | number> = {baseColor};
    for (const [key, number] of Object.entries(config as Record<string, unknown>)) {
      if (key === 'baseColor') continue;
      if (!finishFields.includes(key) || (physicalFields.includes(key) && role !== 'coolerGlass')) {
        throw new Error(role + ' 不支持参数 ' + key + '。');
      }
      const min = key === 'ior' ? 1 : 0;
      const max = key === 'ior' ? 2.333 : key === 'thickness' ? Infinity : 1;
      const value = Number(number);
      if (!Number.isFinite(value) || value < min || value > max) {
        throw new Error(role + ' 的 ' + key + ' 超出范围。');
      }
      material[key] = value;
    }
    materials[role] = material;
  }
  return {schemaVersion: 1, style: {id, name: name.trim(), ...(description === undefined ? {} : {description})}, materials};
}
