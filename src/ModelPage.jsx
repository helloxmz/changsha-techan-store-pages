import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';

function ModelPage() {
  return (
<main>
<header><a className="home-link" href="../../../index.html"><span aria-hidden="true">←&nbsp;</span>返回门店首页</a><h1>长沙黄兴广场沃尔玛侧街店</h1><p>3D 摆位模型 · DEV 待审阅　<a href="平面.html">查看平面图</a>　<a href="../../../组件库/index.html">组件库</a></p></header>
<div className="toolbar" aria-label="模型视图">
<label htmlFor="finish-palette">装修配色</label>
<select defaultValue="warm-gray" id="finish-palette" aria-label="装修配色">
  <option value="warm-gray">暖灰地面 · 米白背板</option>
  <option value="chestnut-light">浅栗木 · 松柏绿</option>
  <option value="chestnut">板栗木 · 松柏绿</option>
  <option value="tea">茶褐木 · 墨松绿</option>
  <option value="pepper">深榆木 · 干椒红</option>
  <option value="original">原配色</option>
</select>
<button data-view="overview" aria-pressed="true">斜视</button><button data-view="entrance" aria-pressed="false">入口</button><button data-view="rear" aria-pressed="false">店尾</button><button data-view="top" aria-pressed="false">俯视</button>
<button type="button" id="zoom-in">放大</button><button type="button" id="zoom-out">缩小</button>
<label><input type="checkbox" id="enhanced-rendering" /> 写实增强</label>
<span id="renderer-status" role="status"></span>
<span id="enhanced-status" role="status"></span>
<label><input type="checkbox" id="labels" defaultChecked /> 柜号</label>
<label><input type="checkbox" id="services" defaultChecked /> 插座与监控</label>
<label><input type="checkbox" id="product-signs" defaultChecked /> 商品吊牌</label>
<label><input type="checkbox" id="track-lights" defaultChecked /> 吊装轨道射灯</label>
<label><input type="checkbox" id="side-walls" defaultChecked /> 左右墙面</label>
<label><input type="checkbox" id="ceiling" /> 天花板</label>
<label><input type="checkbox" id="room-height" defaultChecked /> 店内总高 3.30 m</label>
<label><input type="checkbox" id="upper" defaultChecked /> 05A、06A 上柜</label>
</div>
<div id="viewport" aria-label="可旋转的门店三维模型"><output id="tip" hidden></output></div>
<p id="status">拖动旋转，按住 Shift 拖动平移，滚轮缩放，点击构件查看尺寸。橙色 P 为插座，紫色 C 为摄像头。墙体采用剖切表达，设备安装标高与未指定柜高为示意。左右沿墙组合柜为 0.70 m 带门底柜加 1.45 m 展示上柜，总高 2.15 m。</p>
</main>
  );
}

export function mountModelPage(host) {
  const root = createRoot(host);
  flushSync(() => root.render(<ModelPage />));
}
