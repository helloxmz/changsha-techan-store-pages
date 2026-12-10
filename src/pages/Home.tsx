import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {listStoreEntries, readDraft, discardDraft, publishDatabase} from '../data/readData';
import {storeThumbnail} from '../lib/previewUrls';
import '../styles/home.css';
import '../lib/dev-guard';

function Home() {
  const [stores, setStores] = useState<{name: string; file: string}[]>([]);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState(() => Boolean(readDraft()));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState(false);
  const publishing = useRef(false);

  useEffect(() => {
    let active = true;
    const refreshDraft = () => setDraft(Boolean(readDraft()));
    listStoreEntries().then(entries => {
      if (active) {
        setStores(entries);
        setReady(true);
      }
    }, error => {
      console.error(error);
      if (active) setError(true);
    });
    window.addEventListener('pageshow', refreshDraft);
    window.addEventListener('storage', refreshDraft);
    return () => {
      active = false;
      window.removeEventListener('pageshow', refreshDraft);
      window.removeEventListener('storage', refreshDraft);
    };
  }, []);

  function discard() {
    if (publishing.current || !confirm('丢弃浏览器里的未发布 SQLite 草稿？')) return;
    discardDraft();
    setDraft(false);
  }

  async function publish(event) {
    event.preventDefault();
    if (publishing.current || !ready || (!draft && !file)) return;
    const {token, database} = event.currentTarget.elements;
    const credential = token.value.trim();
    token.value = '';
    if (!credential) {
      setResult('请输入 GitHub 令牌。');
      return;
    }
    publishing.current = true;
    setBusy(true);
    setResult('正在验证并提交 SQLite…');
    try {
      const sha = await publishDatabase(credential, file);
      setResult(sha ? '已提交 ' + sha.slice(0, 7) + '，等待 GitHub Pages 部署。' : 'GitHub 上已经是这份数据库。');
      database.value = '';
      setFile(undefined);
    } catch (error) {
      setResult(error.message);
    } finally {
      setDraft(Boolean(readDraft()));
      publishing.current = false;
      setBusy(false);
    }
  }

  return (
  <main className="page">
    {error && <p className="alert" role="alert">无法读取 SQLite 数据。请通过网站地址打开页面并刷新重试。</p>}
    <header className="page-header">
      <span className="brand-mark">长沙特产店</span>
      <h1>门店设计</h1>
      <p className="lede">按门店查看平面图、完整 3D 模型，或进入布局编辑调整摆位。</p>
      <nav className="crumbs" aria-label="资料库">
        <a href="?page=catalog">门店组件库 <span aria-hidden="true">→</span></a>
        <span className="sep" aria-hidden="true">·</span>
        <a href="?page=products">产品组件库 <span aria-hidden="true">→</span></a>
      </nav>
    </header>
    <section className="stores" aria-label="门店列表">
      {stores.map(({name, file}, index) => {
        const query = '?store=' + encodeURIComponent(name);
        const thumbnail = storeThumbnail(file);
        // 卡片用预生成的静态缩略图（脚本 scripts/build-thumbnails.mjs），
        // 不内嵌 3D：进模型页才加载渲染器与模型。
        return <article key={name}>
          <a className="store-thumb" href={query + '&page=model'} tabIndex={-1} aria-hidden="true">
            {thumbnail
              ? <img src={thumbnail} alt="" loading="lazy" decoding="async" />
              : <span className="store-thumb-empty">暂无缩略图</span>}
          </a>
          <div className="store-details">
            <h2 id={'store-' + index}>{name}</h2>
            <nav aria-labelledby={'store-' + index}>
              <a href={query + '&page=plan'}>平面设计 <span aria-hidden="true">→</span></a>
              <a className="model" href={query + '&page=model'}>完整 3D 模型 <span aria-hidden="true">→</span></a>
              <a className="edit" href={query + '&page=model&edit'}>编辑 3D 布局 <span aria-hidden="true">→</span></a>
            </nav>
          </div>
        </article>;
      })}
    </section>
    <details id="database-publisher">
      <summary>发布到 GitHub</summary>
      <form id="publish-database" onSubmit={publish}>
        <p id="draft-status" role="status">{draft ? '已检测到本地 SQLite 草稿。选择文件会改为发布该文件。' : '当前没有本地草稿。可选择一份 SQLite 文件发布。'}</p>
        <div className="publish-fields">
          <label className="publish-field">
            <span>SQLite 文件 <span className="optional">（可选）</span></span>
            <input name="database" type="file" onChange={event => setFile(event.target.files[0])} accept=".sqlite,.sqlite3,.db" />
          </label>
          <label className="publish-field">
            <span>GitHub 令牌</span>
            <input name="token" type="password" autoComplete="off" required aria-describedby="token-help" />
            <small id="token-help">此仓库的 Contents 读写权限</small>
          </label>
        </div>
        <p className="publish-help">发布会替换 main 分支中的整份门店设计数据库。</p>
        <div className="publish-actions">
          <button type="submit" disabled={busy || !ready || (!draft && !file)}>发布整份 SQLite</button>
          <button type="button" id="discard-draft" hidden={!draft} disabled={busy} onClick={discard}>丢弃本地草稿</button>
        </div>
        <p id="publish-result" role="status">{result}</p>
      </form>
    </details>
  </main>
  );
}

createRoot(document.getElementById('app')).render(<Home />);
