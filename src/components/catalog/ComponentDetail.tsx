import {useEffect, useRef, useState} from 'react';
import {modelUrl, previewUrl, sizeOf} from '../../lib/previewUrls';
import type {ComponentRecord} from '../../types';

interface DetailProps {
  component: ComponentRecord;
  store: string;
  usage: Record<string, string[]>;
  busy: boolean;
  onClose: () => void;
  onSave: (id: string, style: unknown) => void;
}

export function ComponentDetail({component, store, usage, busy, onClose, onSave}: DetailProps) {
  const dialog = useRef(null);
  const frame = useRef(null);
  const backdrop = useRef(false);
  const [style, setStyle] = useState(component.style);
  const [status, setStatus] = useState('保存后，可返回首页发布整份 SQLite。');
  const {id, name, kind} = component;
  const changed = ['body', 'accent', 'finish'].some(key => style[key] !== component.style[key]);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    function send() {
      frame.current?.contentWindow?.postMessage({type: 'component-style-preview', id, style}, location.origin);
    }
    function receive(event) {
      if (event.origin === location.origin && event.source === frame.current?.contentWindow
          && event.data?.type === 'component-preview-ready' && event.data.id === id) send();
    }
    window.addEventListener('message', receive);
    send();
    return () => window.removeEventListener('message', receive);
  }, [id, style]);

  function update(key, value) {
    setStyle(previous => {
      const next = {...previous};
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  }
  function outside(event) {
    const {left, right, top, bottom} = event.currentTarget.getBoundingClientRect();
    return event.target === event.currentTarget
      && (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom);
  }
  async function submit(event) {
    event.preventDefault();
    if (!changed || busy) return;
    try {
      await onSave(id, style);
      setStatus('已保存到草稿。返回首页即可发布整份 SQLite。');
    } catch (error) {
      setStatus(error.message || '保存草稿失败。');
    }
  }

  return <dialog ref={dialog} aria-labelledby="detail-name" onClose={onClose}
    onPointerDown={event => { backdrop.current = event.button === 0 && outside(event); }}
    onClick={event => {
      if (backdrop.current && outside(event)) dialog.current.close();
      backdrop.current = false;
    }}>
    <div className="dialog-header">
      <div><h2 id="detail-name">{name}</h2><p className="spec">{id} · 参考横宽 × 进深{component.height_m === null ? '' : ' × 高'} {sizeOf(component)} m</p></div>
      <form method="dialog"><button>关闭</button></form>
    </div>
    <div className="detail-grid">
      <div className="viewer">
        <iframe ref={frame} title="组件三维预览" src={previewUrl(store, id)} />
        <p className="spec">拖动旋转，滚轮或双指缩放</p>
      </div>
      <form id="style-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>组件样式</legend>
          {[['body', '主体色', '#946640'], ['accent', '辅色', '#254738']].map(([role, label, fallback]) =>
            (role !== 'accent' || kind !== 'drip-tray') && <div className="color-row" key={role}>
              <label htmlFor={role + '-color'}><span>{label}</span>
                <input id={role + '-color'} type="color" value={style[role] ?? fallback} disabled={!style[role]} onChange={event => update(role, event.target.value)} />
              </label>
              <label><span>自定义{label}</span><input type="checkbox" checked={Boolean(style[role])}
                onChange={event => update(role, event.target.checked ? fallback : '')} /></label>
            </div>)}
          {kind !== 'changsha-wall' && <label>表面效果<select value={style.finish ?? ''} onChange={event => update('finish', event.target.value)}>
            <option value="">继承原材质</option><option value="matte">纯色哑光</option><option value="grain">木纹</option>
          </select></label>}
        </fieldset>
        <button id="save-draft" type="submit" disabled={busy || !changed}>保存到 SQLite 草稿</button>
        <button id="reset" type="button" disabled={busy} onClick={() => setStyle({})}>恢复继承</button>
        <p id="save-status" className="spec" role="status">{status}</p>
      </form>
    </div>
    <strong>引用门店</strong>
    <ul id="usage">{Object.entries(usage).map(([store, placements]) =>
      <li key={store}><a href={modelUrl(store)} target="_blank" rel="noreferrer">{store}</a> · {placements.join('、')}</li>)}
      {!Object.keys(usage).length && <li>暂无门店引用</li>}
    </ul>
  </dialog>;
}

