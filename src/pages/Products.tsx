import {lazy, Suspense, useEffect, useLayoutEffect, useRef, useState} from 'react';
import '../lib/dev-guard';
import type {Product} from '../types';
import {createRoot} from 'react-dom/client';
import {loadProducts, showDataError} from '../data/readData';
import {modelIds} from '../domain/products/productModelOptions';
import '../styles/catalog.css';
import '../styles/products.css';

const ProductPreview = lazy(() => import('../components/products/ModelPreview'));

function PreviewDialog({product, onClose}: {product: Product; onClose: () => void}) {
  const dialog = useRef(null);
  const hasModel = modelIds.has(product.id);
  useLayoutEffect(() => {
    dialog.current.showModal();
  }, []);

  return <dialog ref={dialog} onClose={onClose} aria-labelledby="preview-title">
    <div className="dialog-header">
      <h2 id="preview-title">{product.name}</h2>
      <form method="dialog"><button autoFocus>关闭</button></form>
    </div>
    <p className="product-meta">{product.category}{product.form && ' · ' + product.form}</p>
    {hasModel ? <div className="product-detail">
      <p>包装和尺寸为示意。拖动旋转，滚轮或双指缩放。</p>
      <Suspense fallback={<p role="status">正在加载 3D 模型…</p>}>
        <ProductPreview product={product} />
      </Suspense>
    </div> : <div className="product-detail">
      <p>商品照片和具体规格待补录。</p>
    </div>}
  </dialog>;
}

function CardModel({product}) {
  const frame = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setVisible(true);
    }, {rootMargin: '100px'});
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  return <div className="card-preview card-model" ref={frame}>
    {visible && <Suspense fallback={<p role="status">载入 3D 模型…</p>}>
      <ProductPreview product={product} compact />
    </Suspense>}
  </div>;
}
function ProductList({products}: {products: Product[]}) {
  const categories = [...new Set(products.map(product => product.category))];
  const [preview, setPreview] = useState(null);
  const [query, setQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState([]);
  const keyword = query.trim().toLowerCase();
  const matches = products.filter(product =>
    (!selectedCategories.length || selectedCategories.includes(product.category)) &&
    [product.name, product.category, product.form].some(value => value.toLowerCase().includes(keyword))
  );

  return <main>
    <header>
      <nav aria-label="门店导航">
        <a href="?page=home">← 返回门店首页</a>
        <a href="?page=catalog">门店组件库</a>
      </nav>
      <h1>产品组件库</h1>
      <p>有 3D 预览的卡片可直接拖动旋转，点击商品名称查看详情。</p>
    </header>

    <section aria-label="产品组件">
      <div className="filters">
        <label>搜索产品
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="输入产品名称" />
        </label>
        <fieldset className="category-filter">
          <legend>类别</legend>
          <div className="category-options">
            {categories.map(category => <label key={category}>
              <input type="checkbox" checked={selectedCategories.includes(category)} onChange={event => {
                const checked = event.target.checked;
                setSelectedCategories(values => checked ? [...values, category] : values.filter(value => value !== category));
              }} />{category}
            </label>)}
          </div>
        </fieldset>
        <p id="count" role="status">{matches.length ? '共 ' + matches.length + ' 项产品组件' : '没有找到匹配的产品组件'}</p>
      </div>
      <ul id="catalog" aria-label="产品组件列表">{matches.map(product => <li key={product.id}>
        <article className="card card--preview product-card">
          {modelIds.has(product.id)
            ? <CardModel product={product} />
            : <div className="card-preview">暂无商品图片</div>}
          <footer className="card-caption">
            <button className="name product-name" type="button" aria-haspopup="dialog" onClick={() => setPreview(product)}>
              {product.name}
            </button>
            <span className="spec">{product.category}</span>
          </footer>
        </article>
      </li>)}</ul>
    </section>
    {preview && <PreviewDialog product={preview} onClose={() => setPreview(null)} />}
  </main>;
}

loadProducts()
  .then(items => createRoot(document.getElementById('app')).render(<ProductList products={items} />))
  .catch(showDataError);
