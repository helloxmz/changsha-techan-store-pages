import {useLayoutEffect, useMemo} from 'react';
import type {Fixture} from '../../../types';

/**
 * 一个柜体 = 一个组件。
 * 几何仍由现有 drawer 构建（build 回调），本组件只负责生命周期与挂载，
 * 因此组件化不改变外观，却让每个柜子有了独立的 React 边界。
 */
export function FixtureView({data, build, layer}: {
  data: Fixture;
  build: (fixture: Fixture) => any;
  layer: any;   // 柜体层：挂在场景中「原先画柜体」的位置，保持透明材质的混合次序
}) {
  const group = useMemo(() => build(data), [data.id, data.rot]);

  useLayoutEffect(() => {
    if (!group || !layer) return;
    if (group.parent !== layer) layer.add(group);
    return () => { group.parent?.remove(group); };
  }, [group, layer]);

  return null;
}
