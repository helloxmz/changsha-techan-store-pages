import {useEffect, useRef, useState} from 'react';
import {InlinePreview} from './InlinePreview';
import {getThumbnail, sizeOf} from '../../lib/thumbnails';

import type {ComponentRecord} from '../../types';

/** usage: 组件在各门店的引用处数，形如 {store: [placement, ...]}。 */
type UsageMap = Record<string, string[]>;

interface CardProps {
  component: ComponentRecord;
  store: string;
  usage: UsageMap;
  onSelect: (id: string) => void;
  isInteractive: boolean;
  onActivate: (id: string) => void;
}

export function Card({component, store, usage, onSelect, isInteractive, onActivate}: CardProps) {
  const row = useRef(null);
  const [image, setImage] = useState();
  const {id, name, category, style} = component;
  useEffect(() => {
    let active = true;
    setImage(undefined);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      getThumbnail(store, id, style, () => active).then(image => {
        if (active) setImage(image);
      }, () => {
        if (active) setImage(null);
      });
    }, {rootMargin: '250px'});
    observer.observe(row.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [store, id, style]);
  const quantity = Object.values(usage).reduce((sum, placements) => sum + placements.length, 0);
  return <li ref={row}>
    <article className="card card--preview component-card">
      <div className="card-preview" onPointerEnter={event => {
        if (event.pointerType === 'mouse') onActivate(id);
      }}>
        {image ? <img src={image} alt="" /> : <span>{image === null ? '缩略图暂不可用' : '载入缩略图…'}</span>}
        {isInteractive
          ? <InlinePreview store={store} component={component} />
          : <button className="inline-preview-action" type="button" onClick={() => onActivate(id)}
              aria-label={'开启 ' + name + ' 的 3D 预览'}>拖动旋转</button>}
      </div>
      <footer className="card-caption">
        <button className="name component-name" type="button" aria-haspopup="dialog" onClick={() => onSelect(id)}>{name}</button>
        <span className="spec">{category}</span>
        <span className="spec card-dimensions">{sizeOf(component)} m · {quantity} 处引用</span>
      </footer>
    </article>
  </li>;
}

