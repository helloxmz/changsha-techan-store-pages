import {useLayoutEffect, useMemo} from 'react';
import type {Fixture} from '../../../types';

/**
 * 一个柜体 = 一个组件。
 * 几何仍由现有 drawer 构建（build 回调），本组件只负责生命周期与挂载，
 * 因此组件化不改变外观，却让每个柜子有了独立的 React 边界。
 */
export function FixtureView({data, build}: {data: Fixture; build: (fixture: Fixture) => any}) {
  const group = useMemo(() => build(data), [data.id, data.rot]);

  useLayoutEffect(() => () => {
    // 卸载时从场景移除，避免动态增删柜体后残留。
    group?.parent?.remove(group);
  }, [group]);

  return <primitive object={group} />;
}
