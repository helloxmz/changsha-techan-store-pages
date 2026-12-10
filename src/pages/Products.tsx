import {lazy, Suspense, useLayoutEffect, useRef, useState} from 'react';
import '../lib/dev-guard';
import type {Product} from '../types';
import {createRoot} from 'react-dom/client';
import {loadProducts, showDataError} from '../data/readData';
import {modelIds} from '../domain/products/productModelOptions';
import {productThumbnail} from '../lib/previewUrls';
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

  return <main className="page">
    <header className="page-header">
      <nav className="crumbs" aria-label="门店导航">
        <a href="?page=home"><span aria-hidden="true">←</span> 返回门店首页</a>
        <span className="sep" aria-hidden="true">·</span>
        <a href="?page=catalog">门店组件库</a>
      </nav>
      <h1>产品组件库</h1>
      <p className="lede">点击卡片查看详情：有 3D 模型的商品可以在详情里拖动旋转。列表不加载 3D。</p>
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
          {/* 列表只加载预生成的静态缩略图，不挂 3D；3D 在详情弹窗里跑。 */}
          <button className="card-preview card-preview--thumb" type="button" aria-haspopup="dialog"
            onClick={() => setPreview(product)} aria-label={'查看 ' + product.name + ' 的详情'}>
            {productThumbnail(product.id)
              ? <img src={productThumbnail(product.id) as string} alt={`${product.name} 缩略图`}
                loading="lazy" decoding="async" />
              : <>
                <span className="card-preview-kind">{product.category}</span>
                <span className="card-preview-spec">{product.form || '规格待补录'}</span>
              </>}
            {productThumbnail(product.id) && <span className="card-preview-tag">{product.form || product.category}</span>}
          </button>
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

/** 缩略图生成用：?page=products&product-preview=<id> 只渲染这一个商品的 3D，不带页面外壳。 */
function ProductPreviewOnly({products, id}) {
  const product = products.find(item => item.id === id);
  if (!product) return <p role="alert">找不到商品 {id}。</p>;
  return <div className="product-preview-only">
    <Suspense fallback={<p role="status">正在加载 3D 模型…</p>}>
      {/* compact：不渲染"重置视角"等控件，截图里只留模型 */}
      <ProductPreview product={product} compact />
    </Suspense>
  </div>;
}

const previewId = new URLSearchParams(location.search).get('product-preview');
if (previewId) document.documentElement.classList.add('product-preview');

loadProducts()
  .then(items => createRoot(document.getElementById('app')).render(
    previewId
      ? <ProductPreviewOnly products={items} id={previewId} />
      : <ProductList products={items} />))
  .catch(showDataError);
