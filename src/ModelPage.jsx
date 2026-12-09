import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {saveFinishPresetDraft, writeDatabaseFile} from '../数据/读取数据.js';
import {validateFinishPreset} from '../数据/配色方案.js';
import {createRoot} from 'react-dom/client';
import './model-page.css';
import './editor.css';
import {flushSync} from 'react-dom';

const layers = {
  labels: '柜号', outlets: '插座（P）', cameras: '摄像头（C）', 'product-signs': '商品吊牌',
  'track-lights': '吊装轨道射灯', 'left-wall': '左墙面', 'right-wall': '右墙面', ceiling: '天花板',
  'room-height': '店内总高', upper: '05A、06A 上柜',
};

function createModelControls(initial = {}) {
  const listeners = new Set();
  let state = {
    palette: 'warm-gray', view: 'overview', pan: false, ready: false, enhanced: false, busy: false,
    message: '', backend: '', roomHeight: 3.30, presets: [],
    editing: false, layoutDirty: false, fixtures: [], selectedFixture: null,
    canUndo: false, canRedo: false, selectedCount: 0, selectedIds: [], selectionGap: null, autosaveAt: 0, dragMeasure: [],
    storeName: '', catalog: [],
    ...initial,
    toggles: Object.fromEntries(Object.keys(layers).map(id => [id, id !== 'ceiling' && id !== 'right-wall'])),
  };
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(patch) {
      state = {...state, ...patch};
      for (const listener of listeners) listener();
    },
    actions: {},
  };
}

function FinishPresetEditor({controls, state}) {
  const [pending, setPending] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function importPreset(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 64 * 1024) throw new Error('请选择小于 64 KB 的配色 JSON。');
      const preset = validateFinishPreset(JSON.parse(await file.text()));
      controls.actions.previewPreset(preset);
      setPending(preset);
      setStatus('正在预览「' + preset.style.name + '」。保存后写入 SQLite 草稿。');
    } catch (error) {
      setStatus(error instanceof SyntaxError ? '无法解析 JSON，请检查文件格式。' : error.message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!pending || busy) return;
    if (state.presets.some(preset => preset.style.id === pending.style.id)
        && !confirm('用导入的配置更新同 ID 的配色方案？')) return;
    setBusy(true);
    try {
      await saveFinishPresetDraft(pending);
      controls.actions.commitPreset(pending);
      setPending(null);
      setStatus('已保存到 SQLite 草稿。可在首页发布到 GitHub。');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  function exportPreset() {
    const preset = state.preview ?? state.presets.find(item => item.style.id === state.palette);
    if (!preset) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(preset, null, 2) + '\n'], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = preset.style.id + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="toolbar-group palette-tools" role="group" aria-label="管理配色方案">
    <label className="file-action">导入配色 JSON<input type="file" accept=".json,application/json"
      disabled={!state.ready || busy} onChange={importPreset} /></label>
    <button type="button" disabled={!state.ready} onClick={exportPreset}>导出配色</button>
    <button type="button" disabled={!pending || busy} onClick={save}>保存配色草稿</button>
    <output role="status">{status}</output>
  </div>;
}

function SpatialAnchors({controls, disabled, captureId}) {
  const [images, setImages] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function capture() {
    setBusy(true);
    setImages(null);
    setStatus('正在提取当前视角…');
    try {
      setImages(await controls.actions.captureAnchors());
      setStatus('已提取同一视角的两张 PNG。');
    } catch (error) {
      console.error(error);
      setStatus('导出失败，请调整视角或刷新后重试。');
    } finally {
      setBusy(false);
    }
  }

  const current = images && images.id === captureId;
  const stale = images && !current;
  return <>
    <button type="button" disabled={disabled || busy} onClick={capture}>提取空间锚点</button>
    {current && <>
      <a href={images.color} download={`spatial-anchor-color-${images.id}.png`}>下载彩色图</a>
      <a href={images.depth} download={`spatial-anchor-depth-${images.id}.png`}>下载深度图</a>
    </>}
    <output role="status">{stale ? '视角已变化，请重新提取空间锚点。' : status}</output>
  </>;
}

function LayoutEditor({controls, state}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const fixtures = state.fixtures ?? [];
  const selected = state.selectedFixture;
  const catalog = state.catalog ?? [];
  const meters = value => (Number(value) || 0).toFixed(2);
  const leftInput = useRef(null);
  const frontInput = useRef(null);

  function applyWalls() {
    if (!selected) return;
    controls.actions.setFixtureWalls(selected.id, {
      left: leftInput.current?.value,
      front: frontInput.current?.value,
    });
  }

  async function writeFile() {
    if (!confirm('把当前布局写入项目的 数据/门店设计.sqlite？这会直接修改仓库里的文件。')) return;
    setBusy(true);
    setStatus('正在写入项目数据库…');
    try {
      // 先把当前布局固化进草稿，避免把上一版草稿写回文件。
      await controls.actions.saveLayout();
      const bytes = await writeDatabaseFile();
      setStatus(`已写入 ${(bytes / 1024).toFixed(0)} KB，刷新页面后以文件为准。`);
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  // 布局 JSON：跨门店复用同一套摆位（导入时按组件 ID 重建）。
  function exportLayout() {
    const payload = {
      store: state.storeName,
      version: 1,
      exportedAt: new Date().toISOString(),
      fixtures: (state.fixtures ?? []).map(item => ({
        componentId: item.componentId,
        name: item.name,
        left: Number(item.left.toFixed(3)),
        front: Number(item.front.toFixed(3)),
        rot: item.rot,
      })).filter(item => item.componentId),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2) + '\n'], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = (state.storeName || 'store') + '-layout.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importLayout(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const items = Array.isArray(data?.fixtures) ? data.fixtures : [];
      if (!items.length) throw new Error('文件里没有可导入的构件。');
      let added = 0;
      let exact = 0;
      let fallback = 0;
      let missing = 0;
      for (const item of items) {
        if (!item.componentId) { missing += 1; continue; }
        const ok = controls.actions.addFixture(item.componentId);
        const created = controls.getSnapshot().fixtures.at(-1);
        if (!ok || !created) { missing += 1; continue; }
        added += 1;
        // 原坐标放得下就精确落位，否则保留 addFixture 找到的附近空位。
        const placed = controls.actions.setFixtureWalls(created.id, {left: item.left, front: item.front});
        if (placed) exact += 1; else fallback += 1;
        if (item.rot) controls.actions.setFixtureAngle(created.id, item.rot);
      }
      const parts = [`新增 ${added} 件`];
      if (exact) parts.push(`${exact} 件按原坐标落位`);
      if (fallback) parts.push(`${fallback} 件原位置被占用，已放到附近空位`);
      if (missing) parts.push(`${missing} 件无法导入`);
      controls.update({message: `导入完成：${parts.join('，')}。`});
    } catch (error) {
      controls.update({message: '导入失败：' + error.message});
    }
  }

  async function save() {
    setBusy(true);
    setStatus('正在写入 SQLite 草稿…');
    try {
      await controls.actions.saveLayout();
      setStatus('已保存到本地草稿。回首页「发布到 GitHub」即可上传。');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <aside className="editor" aria-label="布局编辑">
    <div className="editor-head">
      <h2>布局编辑</h2>
      <p>构件上拖动＝移动，空白处拖动＝转视角（右键拖动同样可转），方向键微调 5&nbsp;cm（Shift 为 1&nbsp;cm）。
        柜体之间不重叠，撞上会贴住停下；松手吸附 1&nbsp;cm。</p>
    </div>
    <div className="editor-bar">
      <button type="button" onClick={save} disabled={busy || !state.ready}>保存布局草稿</button>
      <button type="button" onClick={() => controls.actions.undo()} disabled={!state.canUndo}>撤销</button>
      <button type="button" onClick={() => controls.actions.redo()} disabled={!state.canRedo}>重做</button>
      <a className="editor-exit" href="../../index.html">退出编辑</a>
    </div>
    {import.meta.env.DEV && <div className="editor-bar">
      <button type="button" onClick={writeFile} disabled={busy}>写入项目数据库</button>
      <span className="editor-hint-inline">仅本地开发可用，会修改 数据/门店设计.sqlite</span>
    </div>}
    <div className="editor-bar">
      <button type="button" onClick={exportLayout}>导出布局</button>
      <label className="editor-file">导入布局
        <input type="file" accept=".json,application/json" onChange={importLayout} />
      </label>
    </div>
    <output className="editor-status" role="status">
      {busy ? '保存中…'
        : status || (state.layoutDirty ? '有未保存的改动'
          : state.autosaveAt ? '已自动保存 ' + new Date(state.autosaveAt).toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit'})
          : '')}
    </output>

    {(state.selectedCount ?? 0) > 1 && <section className="editor-panel">
      <h3>已选 <span className="editor-count">{state.selectedCount}</span> 件</h3>
      <p>拖动整组移动；对齐按整组包围盒处理。</p>
      <div className="editor-align">
        <span className="editor-align-label">整组靠墙</span>
        <button type="button" onClick={() => controls.actions.alignSelection('left')}>靠左墙</button>
        <button type="button" onClick={() => controls.actions.alignSelection('right')}>靠右墙</button>
        <button type="button" onClick={() => controls.actions.alignSelection('front')}>靠入口</button>
        <button type="button" onClick={() => controls.actions.alignSelection('back')}>靠后墙</button>
        <button type="button" onClick={() => controls.actions.alignSelection('center')}>左右居中</button>
        <button type="button" onClick={() => controls.actions.alignSelection('middle')}>前后居中</button>
        <span className="editor-align-label">组内边缘</span>
        <button type="button" onClick={() => controls.actions.alignSelection('edge-left')}>左边缘</button>
        <button type="button" onClick={() => controls.actions.alignSelection('edge-right')}>右边缘</button>
        <button type="button" onClick={() => controls.actions.alignSelection('edge-back')}>后边缘</button>
        <button type="button" onClick={() => controls.actions.alignSelection('edge-front')}>前边缘</button>
      </div>
      {(state.selectedCount === 2) && state.selectionGap && (state.selectionGap.stacked
        ? <p className="editor-note">两件上下叠放，垂直方向互不冲突。</p>
        : <dl className="editor-meta">
          <div><dt>水平净距</dt><dd>{meters(state.selectionGap.x)} m</dd></div>
          <div><dt>前后净距</dt><dd>{meters(state.selectionGap.y)} m</dd></div>
        </dl>)}
      {state.selectedCount >= 3 && <div className="editor-align">
        <span className="editor-align-label">等距分布</span>
        <button type="button" onClick={() => controls.actions.distributeSelection('x')}>水平等距</button>
        <button type="button" onClick={() => controls.actions.distributeSelection('y')}>垂直等距</button>
      </div>}
      <div className="editor-buttons">
        <button type="button" className="editor-danger"
          onClick={() => controls.actions.deleteSelection()}>移出选中</button>
      </div>
    </section>}

    {selected && (state.selectedCount ?? 0) <= 1 && <section className="editor-panel">
      <h3>选中构件</h3>
      <p className="editor-name">{selected.name || selected.id}</p>
      <div className="editor-fields">
        <label>距左墙
          <span className="editor-input">
            <input key={selected.id + ':l'} type="number" step="0.01" min="0" inputMode="decimal"
              defaultValue={Number(selected.left).toFixed(2)} ref={leftInput} aria-label="距左墙，米" />
            <span className="unit">m</span>
          </span>
        </label>
        <label>距入口
          <span className="editor-input">
            <input key={selected.id + ':f'} type="number" step="0.01" min="0" inputMode="decimal"
              defaultValue={Number(selected.front).toFixed(2)} ref={frontInput} aria-label="距入口，米" />
            <span className="unit">m</span>
          </span>
        </label>
        <label>朝向
          <span className="editor-input">
            <input key={selected.id + ':r'} type="number" step="1" min="0" max="359" inputMode="numeric"
              defaultValue={selected.rot} aria-label="朝向角度"
              onClick={event => event.currentTarget.select()}
              onChange={event => controls.actions.setFixtureAngle(selected.id, Number(event.target.value))} />
            <span className="unit">°</span>
          </span>
        </label>
      </div>
      <div className="editor-buttons">
        <button type="button" onClick={applyWalls}>按数值定位</button>
        <button type="button" onClick={() => controls.actions.duplicateFixture(selected.id)}>复制一份</button>
      </div>
      <div className="editor-align" role="group" aria-label="对齐到墙">
        <span className="editor-align-label">对齐</span>
        <button type="button" onClick={() => controls.actions.alignFixtureTo(selected.id, 'left')}>靠左墙</button>
        <button type="button" onClick={() => controls.actions.alignFixtureTo(selected.id, 'right')}>靠右墙</button>
        <button type="button" onClick={() => controls.actions.alignFixtureTo(selected.id, 'front')}>靠入口</button>
        <button type="button" onClick={() => controls.actions.alignFixtureTo(selected.id, 'back')}>靠后墙</button>
        <button type="button" onClick={() => controls.actions.alignFixtureTo(selected.id, 'center')}>左右居中</button>
        <button type="button" onClick={() => controls.actions.alignFixtureTo(selected.id, 'middle')}>前后居中</button>
      </div>
      <dl className="editor-meta">
        <div><dt>占位</dt><dd>{meters(selected.width)} × {meters(selected.depth)} m</dd></div>
        <div><dt>标识</dt><dd>{selected.id}</dd></div>
      </dl>
      <div className="editor-buttons">
        <button type="button" onClick={() => controls.actions.rotateFixture(selected.id, -1)}>↺ 逆时针 90°</button>
        <button type="button" onClick={() => controls.actions.rotateFixture(selected.id, 1)}>↻ 顺时针 90°</button>
        <button type="button" onClick={() => controls.actions.focusFixture(selected.id)}>镜头对准</button>
        <button type="button" className="editor-danger"
          onClick={() => controls.actions.deleteFixture(selected.id)}>移出店内</button>
      </div>
    </section>}

    <section className="editor-panel">
      <h3>店内构件 <span className="editor-count">{fixtures.length}</span></h3>
      <p>Ctrl/⌘ 点击可多选，Shift 点击画布中的构件同样可多选。</p>
      <ul className="fixture-list">
        {fixtures.map(item => <li key={item.id}>
          <button type="button" aria-pressed={state.selectedIds?.includes(item.id)}
            onClick={event => (event.metaKey || event.ctrlKey)
              ? controls.actions.toggleFixture(item.id)
              : controls.actions.selectFixture(item.id)}>
            <span>{item.name || item.id}</span>
            <span className="editor-size">{meters(item.width)}×{meters(item.depth)}</span>
          </button>
        </li>)}
      </ul>
    </section>

    <details className="editor-help">
      <summary>快捷键与手感说明</summary>
      <ul>
        <li><kbd>拖动</kbd> 移动构件，靠近相邻柜体或墙线会自动对齐并出现参考线</li>
        <li><kbd>拖动构件</kbd> 移动；<kbd>拖动空白</kbd> 或 <kbd>右键拖动</kbd> 转视角</li>
        <li><kbd>Shift</kbd> + 点构件 多选；<kbd>Shift</kbd> + 拖空白 平移；<kbd>滚轮</kbd> 缩放；触屏双指缩放</li>
        <li><kbd>方向键</kbd> 微调 5 cm，按住 <kbd>Shift</kbd> 为 1 cm</li>
        <li><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd> 撤销，<kbd>Shift</kbd> 加 Z 重做</li>
        <li><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>D</kbd> 复制选中构件，<kbd>F</kbd> 镜头对准</li>
        <li><kbd>Delete</kbd> 移出店内，<kbd>Esc</kbd> 取消选择</li>
      </ul>
    </details>

    <section className="editor-panel">
      <h3>组件库 <span className="editor-count">{catalog.length}</span></h3>
      <p>拖到店内放置；点「放入」先摆到店中央，再拖动微调。</p>
      <ul className="catalog-list">
        {catalog.map(item => <li key={item.id} draggable
          onDragStart={event => {
            event.dataTransfer.setData('text/x-store-component', item.id);
            event.dataTransfer.effectAllowed = 'copy';
          }}>
          <span>{item.name}</span>
          <span className="editor-size">{item.width_m.toFixed(2)}×{item.depth_m.toFixed(2)}</span>
          <button type="button" onClick={() => controls.actions.addFixture(item.id)}>放入</button>
        </li>)}
      </ul>
    </section>
  </aside>;
}

function ModelPage({controls}) {
  const state = useSyncExternalStore(controls.subscribe, controls.getSnapshot);
  const actions = controls.actions;
  useEffect(() => {
    if (!state.message) return undefined;
    const timer = setTimeout(() => controls.update({message: ''}), 2600);
    return () => clearTimeout(timer);
  }, [state.message, controls]);

  // 标题跟随门店，便于一个站点承载多家店。
  useEffect(() => {
    if (state.storeName) document.title = state.storeName + ' · 3D 模型';
  }, [state.storeName]);

  // 布局改动后自动存草稿：避免忘点保存就关页面。
  useEffect(() => {
    if (!state.layoutDirty || !state.ready || state.busy) return undefined;
    const timer = setTimeout(async () => {
      try {
        await controls.actions.saveLayout();
        // 自动保存不弹 Toast，只在面板状态行留个时间，避免打扰。
        controls.update({autosaveAt: Date.now()});
      } catch (error) {
        controls.update({message: '自动保存失败：' + error.message});
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [state.layoutDirty, state.ready, state.busy, state.fixtures, controls]);

  // 有未保存改动时，离开页面前提示。
  useEffect(() => {
    if (!state.layoutDirty) return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [state.layoutDirty]);
  return (
<main>
<header><a className="home-link" href="../../index.html"><span aria-hidden="true">←&nbsp;</span>返回门店首页</a><h1>{state.storeName || '门店'}</h1><p>{state.editing ? '布局编辑 · 改动写入本地草稿' : '3D 摆位模型'}　<a href="平面.html">查看平面图</a>　<a href="../../组件库/index.html">组件库</a></p></header>
<div className="model-tools">
<div className="toolbar" role="group" aria-label="模型视图">
<SpatialAnchors controls={controls} disabled={!state.ready || state.busy} captureId={state.anchorCaptureId} />
<label htmlFor="finish-palette">装修配色</label>
<select value={state.palette} disabled={!state.ready} onChange={event => actions.palette(event.target.value)} id="finish-palette" aria-label="装修配色">
  {state.presets.map(preset => <option key={preset.style.id} value={preset.style.id}>{preset.style.name}</option>)}
  {state.preview && <option value=":preview">预览 · {state.preview.style.name}</option>}
</select>
{[['overview', '斜视'], ['entrance', '入口'], ['rear', '店尾'], ['top', '俯视']].map(([id, label]) =>
  <button type="button" key={id} disabled={!state.ready} aria-pressed={state.view === id} onClick={() => actions.view(id)}>{label}</button>)}
<button type="button" disabled={!state.ready} aria-pressed={state.pan}
  onClick={() => controls.update({pan: !state.pan})}>平移</button>
<button type="button" disabled={!state.ready} onClick={() => actions.zoom(1 / 1.2)}>放大</button>
<button type="button" disabled={!state.ready} onClick={() => actions.zoom(1.2)}>缩小</button>
<label><input type="checkbox" checked={state.enhanced} disabled={!state.ready || state.busy}
  onChange={event => actions.enhance(event.target.checked)} /> 写实增强</label>
<button type="button" disabled={!state.ready} aria-pressed={state.editing}
  onClick={() => actions.setEditing(!state.editing)}>布局编辑</button>
<span role="status">{state.backend && '渲染器：' + state.backend}</span>
<span role="status">{state.message}</span>
</div>
<div className="toolbar toolbar-secondary">
<div className="toolbar-group" role="group" aria-label="模型图层">
{Object.entries(layers).map(([id, label]) =>
  id === 'left-wall' || id === 'right-wall'
    ? <button type="button" key={id} disabled={!state.ready} aria-pressed={state.toggles[id]}
        onClick={() => actions.layer(id, !state.toggles[id])}>{label}</button>
    : <label key={id}><input type="checkbox" checked={state.toggles[id]} disabled={!state.ready}
    onChange={event => actions.layer(id, event.target.checked)} /> {id === 'room-height' ? `${label} ${state.roomHeight.toFixed(2)} m` : label}</label>)}
</div>
<FinishPresetEditor controls={controls} state={state} />
</div>
</div>
<div className={state.editing ? 'workspace workspace--editing' : 'workspace'}
  onDragOver={event => {
    if (!state.editing) return;
    if (!event.dataTransfer.types.includes('text/x-store-component')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }}
  onDrop={event => {
    if (!state.editing) return;
    const id = event.dataTransfer.getData('text/x-store-component');
    if (!id) return;
    event.preventDefault();
    controls.actions.dropComponent(id, event.clientX, event.clientY);
  }}>
<div id="viewport" aria-label="可旋转的门店三维模型">
  <output id="tip" hidden></output>
  {(state.dragMeasure ?? []).map((item, index) => <span key={index}
    className={'measure measure--' + item.tone}
    style={{left: item.x + 'px', top: item.y + 'px'}}>{item.text}</span>)}
</div>
{state.editing && <LayoutEditor controls={controls} state={state} />}
</div>
{state.message && <div className="toast" role="status">{state.message}</div>}
<p id="status">拖动旋转。开启「平移」后拖动画面，也可按住 Shift 拖动。选择视角可重新居中。滚轮缩放，点击构件查看尺寸。橙色 P 为插座，紫色 C 为摄像头。墙体采用剖切表达，设备安装标高与未指定柜高为示意。左右沿墙组合柜为 0.70 m 带门底柜加 1.45 m 展示上柜，总高 2.15 m。</p>
</main>
  );
}

export function mountModelPage(host, initial) {
  const controls = createModelControls(initial);
  const root = createRoot(host);
  flushSync(() => root.render(<ModelPage controls={controls} />));
  return controls;
}
