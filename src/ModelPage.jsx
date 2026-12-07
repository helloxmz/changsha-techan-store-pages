import {useState, useSyncExternalStore} from 'react';
import {saveFinishPresetDraft} from '../数据/读取数据.js';
import {validateFinishPreset} from '../数据/配色方案.js';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';

const layers = {
  labels: '柜号', outlets: '插座（P）', cameras: '摄像头（C）', 'product-signs': '商品吊牌',
  'track-lights': '吊装轨道射灯', 'left-wall': '左墙面', 'right-wall': '右墙面', ceiling: '天花板',
  'room-height': '店内总高', upper: '05A、06A 上柜',
};

function createModelControls() {
  const listeners = new Set();
  let state = {
    palette: 'warm-gray', view: 'overview', pan: false, ready: false, enhanced: false, busy: false,
    message: '', backend: '', roomHeight: 3.30, presets: [],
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

function ModelPage({controls}) {
  const state = useSyncExternalStore(controls.subscribe, controls.getSnapshot);
  const actions = controls.actions;
  return (
<main>
<header><a className="home-link" href="../../../index.html"><span aria-hidden="true">←&nbsp;</span>返回门店首页</a><h1>长沙黄兴广场沃尔玛侧街店</h1><p>3D 摆位模型 · DEV 待审阅　<a href="平面.html">查看平面图</a>　<a href="../../../组件库/index.html">组件库</a></p></header>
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
<div id="viewport" aria-label="可旋转的门店三维模型"><output id="tip" hidden></output></div>
<p id="status">拖动旋转。开启「平移」后拖动画面，也可按住 Shift 拖动。选择视角可重新居中。滚轮缩放，点击构件查看尺寸。橙色 P 为插座，紫色 C 为摄像头。墙体采用剖切表达，设备安装标高与未指定柜高为示意。左右沿墙组合柜为 0.70 m 带门底柜加 1.45 m 展示上柜，总高 2.15 m。</p>
</main>
  );
}

export function mountModelPage(host) {
  const controls = createModelControls();
  const root = createRoot(host);
  flushSync(() => root.render(<ModelPage controls={controls} />));
  return controls;
}
