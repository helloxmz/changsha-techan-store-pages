import {componentThumbnail, sizeOf} from '../../lib/previewUrls';

import type {ComponentRecord} from '../../types';

/** usage: 组件在各门店的引用处数，形如 {store: [placement, ...]}。 */
type UsageMap = Record<string, string[]>;

interface CardProps {
  component: ComponentRecord;
  usage: UsageMap;
  onSelect: (id: string) => void;
}

/**
 * 组件库卡片：只做信息展示，不挂 3D。
 * 列表里有几十张卡，每张都开一个 3D 上下文（WebGPU 设备 + wasm 之外还有材质/几何）
 * 代价很高；3D 只在详情弹窗里按需加载，一次只跑一个。
 */
export function Card({component, usage, onSelect}: CardProps) {
  const {id, name, category, kind} = component;
  const quantity = Object.values(usage).reduce((sum, placements) => sum + placements.length, 0);
  const stores = Object.keys(usage).length;
  const thumbnail = componentThumbnail(id);
  return <li>
    <article className="card card--preview component-card">
      {/* 整块预览区就是"打开详情"的点击目标。图是预生成的静态缩略图（WebP），
          不是实时 3D：列表里只加载 <img>，详情弹窗才起渲染上下文。 */}
      <button className="card-preview card-preview--thumb" type="button" aria-haspopup="dialog"
        onClick={() => onSelect(id)} aria-label={'查看 ' + name + ' 的详情与 3D 预览'}>
        {thumbnail
          ? <img src={thumbnail} alt={`${name} 缩略图`} loading="lazy" decoding="async" />
          : <>
            <span className="card-preview-kind">{category}</span>
            <span className="card-preview-spec">{sizeOf(component)} m</span>
            <span className="card-preview-hint">{quantity ? `用于 ${stores} 家门店 · ${quantity} 处` : '暂无引用'}</span>
          </>}
        {thumbnail && <span className="card-preview-tag">{quantity ? `${quantity} 处引用` : '暂无引用'}</span>}
      </button>
      <footer className="card-caption">
        <button className="name component-name" type="button" aria-haspopup="dialog" onClick={() => onSelect(id)}>{name}</button>
        <span className="spec">{kind ?? category}</span>
        <span className="spec card-dimensions">{sizeOf(component)} m · {quantity} 处引用</span>
      </footer>
    </article>
  </li>;
}
