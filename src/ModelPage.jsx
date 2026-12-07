import {useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';

const layers = {
  labels: '柜号', services: '插座与监控', 'product-signs': '商品吊牌',
  'track-lights': '吊装轨道射灯', 'side-walls': '左右墙面', ceiling: '天花板',
  'room-height': '店内总高', upper: '05A、06A 上柜',
};

function createModelControls() {
  const listeners = new Set();
  let state = {
    palette: 'warm-gray', view: 'overview', ready: false, enhanced: false, busy: false,
    message: '', backend: '', roomHeight: 3.30,
    toggles: Object.fromEntries(Object.keys(layers).map(id => [id, id !== 'ceiling'])),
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

function ModelPage({controls}) {
  const state = useSyncExternalStore(controls.subscribe, controls.getSnapshot);
  const actions = controls.actions;
  return (
<main>
<header><a className="home-link" href="../../../index.html"><span aria-hidden="true">←&nbsp;</span>返回门店首页</a><h1>长沙黄兴广场沃尔玛侧街店</h1><p>3D 摆位模型 · DEV 待审阅　<a href="平面.html">查看平面图</a>　<a href="../../../组件库/index.html">组件库</a></p></header>
<div className="toolbar" aria-label="模型视图">
<label htmlFor="finish-palette">装修配色</label>
<select value={state.palette} disabled={!state.ready} onChange={event => actions.palette(event.target.value)} id="finish-palette" aria-label="装修配色">
  <option value="warm-gray">暖灰地面 · 米白背板</option>
  <option value="chestnut-light">浅栗木 · 松柏绿</option>
  <option value="chestnut">板栗木 · 松柏绿</option>
  <option value="tea">茶褐木 · 墨松绿</option>
  <option value="pepper">深榆木 · 干椒红</option>
  <option value="original">原配色</option>
</select>
{[['overview', '斜视'], ['entrance', '入口'], ['rear', '店尾'], ['top', '俯视']].map(([id, label]) =>
  <button type="button" key={id} disabled={!state.ready} aria-pressed={state.view === id} onClick={() => actions.view(id)}>{label}</button>)}
<button type="button" disabled={!state.ready} onClick={() => actions.zoom(1 / 1.2)}>放大</button>
<button type="button" disabled={!state.ready} onClick={() => actions.zoom(1.2)}>缩小</button>
<label><input type="checkbox" checked={state.enhanced} disabled={!state.ready || state.busy}
  onChange={event => actions.enhance(event.target.checked)} /> 写实增强</label>
<span role="status">{state.backend && '渲染器：' + state.backend}</span>
<span role="status">{state.message}</span>
{Object.entries(layers).map(([id, label]) =>
  <label key={id}><input type="checkbox" checked={state.toggles[id]} disabled={!state.ready}
    onChange={event => actions.layer(id, event.target.checked)} /> {id === 'room-height' ? `${label} ${state.roomHeight.toFixed(2)} m` : label}</label>)}
</div>
<div id="viewport" aria-label="可旋转的门店三维模型"><output id="tip" hidden></output></div>
<p id="status">拖动旋转，按住 Shift 拖动平移，滚轮缩放，点击构件查看尺寸。橙色 P 为插座，紫色 C 为摄像头。墙体采用剖切表达，设备安装标高与未指定柜高为示意。左右沿墙组合柜为 0.70 m 带门底柜加 1.45 m 展示上柜，总高 2.15 m。</p>
</main>
  );
}

export function mountModelPage(host) {
  const controls = createModelControls();
  const root = createRoot(host);
  flushSync(() => root.render(<ModelPage controls={controls} />));
  return controls;
}
