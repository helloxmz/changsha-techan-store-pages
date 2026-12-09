import {useEffect, useRef, useState} from 'react';
import '../styles/catalog.css';
import '../lib/dev-guard';
import {createRoot} from 'react-dom/client';
import {loadDesign, saveComponentDraft} from '../data/readData';
import {Card} from '../components/catalog/Card';
import {ComponentDetail} from '../components/catalog/ComponentDetail';
import type {ComponentRecord} from '../types';

function Catalog() {
  const [components, setComponents] = useState<ComponentRecord[] | null>(null);
  const [usage, setUsage] = useState<Record<string, Record<string, string[]>>>({});
  const [store, setStore] = useState('');
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [activePreview, setActivePreview] = useState<string | null>(null);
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
  type UsageByComponent = Record<string, Record<string, string[]>>;
  const usageMap = usage as UsageByComponent;
  const visible = components?.filter(component => {
    const words = [component.name, component.id, ...Object.entries(usageMap[component.id] ?? {})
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
        <nav aria-label="组件库导航"><a href="?page=home">← 返回门店首页</a></nav>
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
