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
    // build 可以返回 null（几何自己画进场景/图层）或数据对象；只有 Object3D 才需要挂载。
    // 以前小仓库的工厂返回的是数据对象，被 add() 之后每页都会报一次
    // "THREE.Object3D.add: object not an instance of THREE.Object3D"。
    if (!object?.isObject3D || !layer) return;
    if (object.parent !== layer) layer.add(object);
    return () => { object.parent?.remove(object); };
  }, [object, layer]);

  return null;
}
