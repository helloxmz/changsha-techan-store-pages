import {useEffect, useRef, useState} from 'react';
import '../lib/dev-guard.js';
import {createRoot} from 'react-dom/client';
import {loadDesign, saveComponentDraft} from '../../数据/读取数据.js';

const modelUrl = store => '../门店/' + encodeURIComponent(store) + '/模型.html';
const previewUrl = (store, id) => modelUrl(store) + '?component-preview=' + encodeURIComponent(id);
const sizeOf = component => [component.width_m, component.depth_m, component.height_m]
  .filter(value => value !== null).map(value => value.toFixed(2)).join(' × ');
let previewQueue = Promise.resolve();
const thumbnails = new Map();
const databaseUrl = new URL('../数据/门店设计.sqlite', import.meta.url).href;

function getThumbnail(store, id, style, isActive) {
  const key = JSON.stringify([databaseUrl, store, id, style.body, style.accent, style.finish]);
  if (thumbnails.has(key)) return Promise.resolve(thumbnails.get(key));
  const task = previewQueue.then(async () => {
    if (thumbnails.has(key)) return thumbnails.get(key);
    if (!isActive()) return undefined;
    const image = await captureThumbnail(store, id, style);
    if (image) {
      if (thumbnails.size >= 60) thumbnails.delete(thumbnails.keys().next().value);
      thumbnails.set(key, image);
    }
    return image;
  });
  previewQueue = task.catch(() => {});
  return task;
}

function captureThumbnail(store, id, style) {
  return new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.className = 'thumbnail-renderer';
    frame.title = '组件缩略图渲染';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    function finish(url) {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      frame.remove();
      resolve(url);
    }
    function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.id !== id) return;
      if (event.data.type === 'component-preview-ready') {
        frame.contentWindow.postMessage({type: 'component-thumbnail-request', id, style}, location.origin);
      } else if (event.data.type === 'component-thumbnail') {
        const {url} = event.data;
        finish(typeof url === 'string' && url.startsWith('data:image/png;base64,') ? url : null);
      }
    }
    const timeout = setTimeout(() => finish(null), 15000);
    window.addEventListener('message', receive);
    frame.src = previewUrl(store, id);
    document.body.append(frame);
  });
}

function InlinePreview({store, component}) {
  const frame = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('loading');
  const {id, name, style} = component;

  useEffect(() => {
    const timeout = setTimeout(() => setStatus('failed'), 15000);
    function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow
          || event.data?.type !== 'component-preview-ready' || event.data.id !== id) return;
      clearTimeout(timeout);
      event.source.postMessage({type: 'component-style-preview', id, style}, location.origin);
      setStatus('ready');
    }
    window.addEventListener('message', receive);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
    };
  }, [attempt, id, style]);

  return <>
    {status !== 'failed' && <iframe key={attempt} ref={frame} className="inline-model"
      data-ready={status === 'ready'} title={name + '的交互式 3D 预览'} src={previewUrl(store, id)} />}
    {status === 'loading' && <span className="inline-preview-action" role="status">正在加载 3D 预览…</span>}
    {status === 'failed' && <button className="inline-preview-action" type="button" onClick={() => {
      setStatus('loading');
      setAttempt(value => value + 1);
    }}>重试 3D 预览</button>}
  </>;
}

function Card({component, store, usage, onSelect, isInteractive, onActivate}) {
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

function ComponentDetail({component, store, usage, busy, onClose, onSave}) {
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
        <p className="spec">拖动旋转，滚轮缩放</p>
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

function Catalog() {
  const [components, setComponents] = useState(null);
  const [usage, setUsage] = useState({});
  const [store, setStore] = useState('');
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState(null);
  const [activePreview, setActivePreview] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    loadDesign().then(({componentCatalog, componentUsage, previewStore}) => {
      setComponents(componentCatalog);
      setUsage(componentUsage);
      setStore(previewStore);
    }).catch(error => {
      console.error(error);
      setError(true);
    });
  }, []);
  const visible = components?.filter(component => {
    const words = [component.name, component.id, ...Object.entries(usage[component.id] ?? {})
      .flatMap(([store, placements]) => [store, ...placements])];
    return (!categories.length || categories.includes(component.category))
      && words.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  });
  const detail = components?.find(component => component.id === selected);

  async function save(id, style) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await saveComponentDraft(id, style);
      setComponents(items => items.map(item => item.id === id ? {...item, style} : item));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <>
    <main>
      <header>
        <nav aria-label="组件库导航"><a href="../index.html">← 返回门店首页</a></nav>
        <h1>门店组件库</h1>
        <p>在卡片预览区拖动旋转，点击组件名称查看详情和配色。</p>
      </header>
      <div className="filters">
        <label>搜索组件<input id="search" type="search" placeholder="名称、组件 ID 或门店"
          value={search} onChange={event => setSearch(event.target.value)} /></label>
        <fieldset className="category-filter"><legend>类别</legend>
          <div id="category" className="category-options">
            {[...new Set(components?.map(item => item.category))].map(category =>
              <label key={category}><input type="checkbox" checked={categories.includes(category)} onChange={event => {
                const checked = event.target.checked;
                setCategories(values => checked ? [...values, category] : values.filter(value => value !== category));
              }} />{category}</label>)}
          </div>
        </fieldset>
        <p id="count" role="status">{visible ? visible.length ? '共 ' + visible.length + ' 种组件' : '没有找到匹配的组件' : '正在读取组件…'}</p>
      </div>
      {error && <p role="alert">无法读取 SQLite 数据。请刷新页面重试。</p>}
      <ul id="catalog" aria-label="组件列表">{visible?.map(component =>
        <Card key={component.id} component={component} store={store} usage={usage[component.id] ?? {}}
          isInteractive={!detail && activePreview === component.id} onActivate={setActivePreview}
          onSelect={id => { setActivePreview(null); setSelected(id); }} />)}</ul>
    </main>
    {detail && <ComponentDetail key={detail.id} component={detail} store={store} usage={usage[detail.id] ?? {}}
      busy={busy} onClose={() => setSelected(null)} onSave={save} />}
  </>;
}

createRoot(document.getElementById('app')).render(<Catalog />);
