import {useLayoutEffect, useMemo} from 'react';

/**
 * 门店结构（招牌、小仓库、墙体、岛台…）的通用宿主。
 * build 里仍用现有工厂画几何，本组件只管生命周期与挂载层级，
 * 所以结构组件化不改变外观，却让每个结构有了独立的 React 边界。
 */
export function StructureView({build, layer, name}: {
  build: (parent: any) => any;
  layer: any;   // 挂载层级：决定它出现在场景中的位置
  name?: string;
}) {
  const object = useMemo(() => build(layer), [layer, name]);

  useLayoutEffect(() => {
    if (!object || !layer) return;
    if (object.parent !== layer) layer.add(object);
    return () => { object.parent?.remove(object); };
  }, [object, layer]);

  return null;
}
