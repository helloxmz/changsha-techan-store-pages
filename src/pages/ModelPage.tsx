import {useEffect, useState, useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {createModelControls, layers} from '../state/modelControls';
import {FinishPresetEditor} from '../components/editor/FinishPresetEditor';
import {SpatialAnchors} from '../components/editor/SpatialAnchors';
import {LayoutEditor} from '../components/editor/LayoutEditor';
import type {ModelControls, ModelState} from '../types';
import '../styles/model-page.css';
import '../styles/editor.css';

function ModelPage({controls}: {controls: ModelControls}) {
  const state = useSyncExternalStore(controls.subscribe, controls.getSnapshot) as ModelState;
  const actions = controls.actions;
  // 控制条：手机上默认全部收起，只留模型本身；桌面常驻展开。
  // 用按钮 + aria-expanded 而不是 <details>，避免 ::details-content 的浏览器差异。
  const wideQuery = '(min-width: 40.0625rem)';
  const [toolsOpen, setToolsOpen] = useState(() => window.matchMedia(wideQuery).matches);
  useEffect(() => {
    const wide = window.matchMedia(wideQuery);
    const sync = () => setToolsOpen(wide.matches);
    wide.addEventListener('change', sync);
    return () => wide.removeEventListener('change', sync);
  }, []);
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
<main className="page page--wide page--stage">
<header className="page-header page-header--compact">
<nav className="crumbs" aria-label="门店导航">
<a href="?page=home"><span aria-hidden="true">←</span> 门店首页</a>
<span className="sep" aria-hidden="true">·</span>
<a href={'?page=plan&store=' + encodeURIComponent(state.storeName || '')}>平面图</a>
<span className="sep" aria-hidden="true">·</span>
<a href="?page=catalog">组件库</a>
</nav>
<h1>{state.storeName || '门店'}</h1>
<p className="lede">{state.editing ? '布局编辑 · 改动写入本地草稿' : '3D 摆位模型'}</p>
</header>
<div className="model-tools" data-open={toolsOpen ? 'true' : 'false'}>
<button type="button" className="model-tools-toggle" aria-expanded={toolsOpen} aria-controls="model-tools-body"
  onClick={() => setToolsOpen(open => !open)}>视图与配色</button>
<div className="model-tools-body" id="model-tools-body">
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
  {!state.ready && !state.loadError && <div className="viewer-loading" role="status" aria-live="polite">
    <div className="viewer-loading-body">
      <span className="viewer-spinner" aria-hidden="true"></span>
      <span className="viewer-loading-text">{state.loadingText || '正在加载 3D 模型…'}</span>
    </div>
  </div>}
  {!state.ready && state.loadError && <p className="error viewer-load-error" role="alert">{state.loadError}</p>}
  <output id="tip" hidden></output>
  {(state.dragMeasure ?? []).map((item, index) => <span key={index}
    className={'measure measure--' + item.tone}
    style={{left: item.x + 'px', top: item.y + 'px'}}>{item.text}</span>)}
</div>
{state.editing && <LayoutEditor controls={controls} state={state} />}
</div>
{state.message && <div className="toast" role="status">{state.message}</div>}
<p id="status"><span className="hint-pointer">拖动旋转。开启「平移」后拖动画面，也可按住 Shift 拖动。选择视角可重新居中。滚轮缩放，点击构件查看尺寸。</span><span className="hint-touch">单指拖动旋转，双指捏合缩放，双指拖动平移。选择视角可重新居中，点按构件查看尺寸。{' '}</span>橙色 P 为插座，紫色 C 为摄像头。墙体采用剖切表达，设备安装标高与未指定柜高为示意。左右沿墙组合柜为 0.70 m 带门底柜加 1.45 m 展示上柜，总高 2.15 m。</p>
</main>
  );
}

export function mountModelPage(host, initial) {
  const controls = createModelControls(initial);
  const root = createRoot(host);
  flushSync(() => root.render(<ModelPage controls={controls} />));
  return controls;
}
