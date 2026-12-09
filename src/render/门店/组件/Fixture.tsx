import {useLayoutEffect, useMemo, useState} from 'react';
import type {Fixture} from '../../../types';

/**
 * 一个柜体 = 一个组件。
 * 几何仍由现有 drawer 构建（build 回调），本组件只负责生命周期与挂载，
 * 因此组件化不改变外观，却让每个柜子有了独立的 React 边界。
 */
export function FixtureView({data, build, layer, subscribe}: {
  data: Fixture;
  build: (fixture: Fixture) => any;
  layer: any;   // 柜体层：挂在场景中「原先画柜体」的位置，保持透明材质的混合次序
  /** 按柜体订阅交互事件：新增某柜体的独立交互时，只改这个组件，不必碰中央状态机。 */
  subscribe?: (id: string, hooks: {
    onHover?: (hovered: boolean) => void;
    onSelect?: (selected: boolean) => void;
  }) => () => void;
}) {
  const group = useMemo(() => build(data), [data.id, data.rot]);
  // 组件自己的交互状态：后续要加「单柜展开/预览」之类，直接在这里放。
  const [, setHovered] = useState(false);
  const [, setSelected] = useState(false);

  useLayoutEffect(() => {
    if (!subscribe) return;
    return subscribe(data.id, {onHover: setHovered, onSelect: setSelected});
  }, [subscribe, data.id]);

  useLayoutEffect(() => {
    if (!group || !layer) return;
    if (group.parent !== layer) layer.add(group);
    return () => { group.parent?.remove(group); };
  }, [group, layer]);

  return null;
}
