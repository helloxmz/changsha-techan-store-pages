import {createFixtureResolver} from '../../domain/components/fixtureResolver';
import {createLayoutGeometry} from './storeLayoutGeometry';

import type {ComponentRecord, StoreData} from '../../types';

export function renderPlan(storeData: StoreData, componentCatalog: ComponentRecord[]) {
  const resolveFixture = createFixtureResolver(componentCatalog);
  const {fixture, fixtureOutline, islandTierOutline} = createLayoutGeometry(storeData);
  storeData.fixtures = storeData.fixtures.map(item => resolveFixture(item, storeData.scale));
  const element = (id: string) => document.getElementById(id);
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const svgNamespace = 'http://www.w3.org/2000/svg';
  function svg(parent: Element, tag: string, attributes: Record<string, string | number> = {}, content?: string) {
    const node = document.createElementNS(svgNamespace,tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
  }

  const scenePlan = element('store-layout');
  const building = svg(scenePlan,'g');
  const outlines = svg(scenePlan,'g');
  const markers = svg(scenePlan,'g',{class:'component-name','pointer-events':'none'});
  const measurements = element('fixture-measurements');
  const selection = element('hotspots');
  const meters = (value,axis) => (value/storeData.scale[axis]).toFixed(2);
  const points = outline => outline.map(pair=>pair.join(',')).join(' ');
  const rect = ({x,y,w,d}) => ({x,y,width:w,height:d});
  const caption = (parent,x,y,content,attributes={}) =>
    svg(parent,'text',{x,y,'text-anchor':'middle',...attributes},content);
  const line = (parent,d,attributes={}) =>
    svg(parent,'path',{d,fill:'none',...attributes});
  // 轮廓约定：前 4 点是矩形，第 5、6 点（step / streetLeft）是可选的 L 形缺口。
  // 矩形门店没有后两点时退化为 frontLeft，避免对 undefined 取下标。
  const [rearLeft, rearRight, frontRight, frontLeft] = storeData.footprint;
  const step = storeData.footprint[4] ?? frontLeft;
  const streetLeft = storeData.footprint[5] ?? frontLeft;
  const entry = storeData.storefront;
  const shutterY = entry.y+entry.d;
  // 小仓库是可选结构：没有 storage 构件时跳过相关图形，而不是对 undefined 取属性。
  const storage = fixture('storage');
  const storageRight = storage ? storage.x + storage.w : 0;
  const storageFront = storage ? storage.y + storage.d : 0;
  const aisleCenter = storage ? (storageRight + rearRight[0]) / 2 : (rearRight[0] + rearLeft[0]) / 2;
  svg(building,'polygon',{points:points(storeData.footprint),fill:'#fffdf7'});
  svg(building,'rect',{...rect(entry),fill:'#e8ede4'});
  if (storage) svg(building,'rect',{...rect(storage),fill:'#e4d5bb'});
  line(building,`M${rearLeft}H${rearRight[0]}V${frontRight[1]} M${rearLeft}V${streetLeft[1]}H${step[0]}V${frontLeft[1]}`,
    {stroke:'#233f36','stroke-width':9});
  if (storage) {
    line(building,`M${storageRight} ${storage.y}V${storageFront}`,{stroke:'#233f36','stroke-width':storeData.partitionThickness});
    line(building,`M${storage.x} ${storageFront}H${storageRight}`,{stroke:'#8b7155','stroke-width':5,'stroke-dasharray':'9 5'});
    line(building,`M${storageRight} ${storeData.rearBoundary}H${rearRight[0]}`,{stroke:'#789082','stroke-width':3,'stroke-dasharray':'13 10'});
  }
  line(building,`M${entry.x} ${entry.y}V${shutterY}H${entry.x+entry.w}V${entry.y}`,
    {stroke:'#31564b','stroke-width':6,'stroke-dasharray':'15 7'});
  caption(markers,entry.x+entry.w/2,shutterY+44,'临街卷帘门 · 净开口待量');
  if (storage) caption(markers,storage.x+storage.w/2,storageFront-14,'朝收银台 · 布帘');
  if (storage) {
    caption(markers,aisleCenter,storage.y+170,'右侧走廊');
    caption(markers,aisleCenter,storage.y+210,`约 ${meters(rearRight[0]-storageRight,'x')} m（家具未扣除）`);
  }

  const tones = {'02':'#dce9e4','04-tray':'#adbab5','05A':'#aac3d8','06A':'#aac3d8',sealer:'#dce9e4','03-vacuum':'#d8e7e1'};
  function itemLabel(item) {
    const height = item.height == null ? '' : ` · 高 ${item.height.toFixed(2)} m`;
    return `横宽 ${meters(item.w,'x')} m × 进深 ${meters(item.d,'y')} m${height}`;
  }
  for (const item of storeData.fixtures) {
    // 与 3D 一致：已标记删除的构件，平面图也不再画。
    if (item.removed) continue;
    const {id,name,info,x,y,w,d,kind,trayRows} = item;
    const label = itemLabel(item);
    // 与 3D 完全一致的旋转：
    // 3D 里构件挂在以中心为原点的 Group 上（group.rotation.y = +θ），旋转发生在
    // **世界坐标**里；而平面坐标的 x/y 每米单位数不同（scale.x ≠ scale.y），
    // 所以不能直接套 SVG rotate（那会是近似，形状会有约 5% 的错切）。
    // 这里把"平面→世界→旋转→平面"这个线性变换写成 SVG matrix，结果与 3D 严格一致。
    const deg = Number(item.rot) || 0;
    const cx = x + w / 2;
    const cy = y + d / 2;
    // 每个构件都包一层带 data-level 的组：分层切换靠它筛，旋转矩阵也挂在这层。
    const level = Number(item.baseElevation) || 0;
    const turn = parent => {
      if (!deg) {
        const plain = svg(parent, 'g', {});
        plain.setAttribute('data-level', String(level));
        return plain;
      }
      const rad = deg * Math.PI / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const sx = storeData.scale.x;
      const sy = storeData.scale.y;
      // 推导：平面→世界 (px/sx, py/sy) → 绕 Y 旋转 → 世界→平面 (·sx, ·sy)，得到
      //   px' = px·cosθ + py·(sx/sy)·sinθ
      //   py' = -px·(sy/sx)·sinθ + py·cosθ
      // 已用数值脚本验证与「世界旋转后再投影」逐位相等。
      const a = cos;
      const b = -(sy / sx) * sin;
      const c = (sx / sy) * sin;
      const d = cos;
      const e = cx - (a * cx + c * cy);
      const f = cy - (b * cx + d * cy);
      const rotated = svg(parent, 'g', {transform: `matrix(${a} ${b} ${c} ${d} ${e} ${f})`});
      rotated.setAttribute('data-level', String(level));
      return rotated;
    };
    const outlineLayer = turn(outlines);
    const markerLayer = turn(markers);
    const hotspotLayer = turn(selection);
    if (kind === 'changsha-wall') {
      const start = y-d/2;
      const marker = svg(hotspotLayer,'rect',{x,y:start,width:12,height:d,rx:3,tabindex:0,
        'data-fixture':id,'data-name':name,'data-info':info,'aria-label':name+'。'+info});
      svg(marker,'title',{},name);
      line(outlineLayer,`M${x+6} ${start}v${d}`,{stroke:'#a45144','stroke-width':4,'stroke-dasharray':'13 8'});
      continue;
    }
    if (id==='08' && storeData.island?.tiers) {
      // 只有门店配置了 layout.island 才画分层轮廓，否则退化成普通矩形。
      storeData.island.tiers.forEach((_,index) => {
        svg(outlineLayer,'polygon',{points:points(islandTierOutline(item,index)),fill:['#966d48','#b38c62','#c8a67d'][index],
          stroke:'#31564b','stroke-width':4});
      });
    } else if (id!=='storage' && id!=='01') {
      const overlay = kind==='upper';
      svg(outlineLayer,'rect',{...rect(item),rx:4,fill:tones[id] ?? '#e3d5bd',stroke:'#31564b','stroke-width':4,
        ...(overlay ? {'fill-opacity':.65,'stroke-dasharray':'9 5'} : {})});
      if (kind==='cooler') {
        line(outlineLayer,`M${x+8} ${y+d*.30}H${x+w-8} M${x+8} ${y+d*.76}H${x+w-8}`,
          {stroke:'#6b9188','stroke-width':4});
      }
      if (kind==='vacuum' || kind==='sealer') {
        svg(outlineLayer,'rect',{x:x+w*.12,y:y+d*.12,width:w*.76,height:d*.76,rx:8,
          fill:'#a9bdbe',stroke:'#4d6667','stroke-width':3});
        if (kind==='sealer') svg(outlineLayer,'ellipse',{cx:x+w*.42,cy:y+d/2,rx:w*.19,ry:d*.19,
          fill:'#d9e1dd',stroke:'#4d6667','stroke-width':3});
        else line(outlineLayer,`M${x+w*.74} ${y+d*.22}v${d*.56}`,{stroke:'#4d6667','stroke-width':4});
      }
      if (kind==='rack') {
        line(outlineLayer,`M${x+w*.68} ${y+18}V${y+d-18}`,
          {stroke:'#714b37','stroke-width':8,'stroke-dasharray':'22 12'});
      }
      if (trayRows > 0) {
        const rows = trayRows;
        for (const col of [.26,.74]) for (let row=0;row<rows;row++) {
          svg(outlineLayer,'circle',{cx:x+w*col,cy:y+d*(row+.6)/(rows+.2),r:.15*storeData.scale.x,fill:'#b7a68c',stroke:'#6b6258','stroke-width':4});
        }
      }
    }
    const hotspot = svg(hotspotLayer,id==='08' ? 'polygon' : 'rect',{
      ...(id==='08' ? {points:points(fixtureOutline(item))} : rect(item)),tabindex:0,
      'data-fixture':id,'data-name':name,'data-info':label+'。'+info,'aria-label':name+'。'+label+'。'+info
    });
    svg(hotspot,'title',{},name+' · '+label);
    if (id==='01') continue;
    if (id==='storage' || id.startsWith('03-') || id==='sealer') {
      caption(markerLayer,x+w/2,y+d/2,id==='storage' ? '小仓库' : name.replace(/^03 /,''),{'font-size':20});
    } else if (!id.includes('-')) {
      svg(markers,'circle',{cx:x+w/2,cy:y+d/2,r:22,fill:'#1a1a1a',stroke:'#fff','stroke-width':3});
      caption(markers,x+w/2,y+d/2+6,id,{fill:'#fff','font-size':16});
    }
    if (['04-tray','05A','06A','sealer'].includes(id) || id.startsWith('11-table')) continue;
    const depthX = x<500 ? x-32 : x+w+29;
    const widthY = y+d+23;
    line(measurements,`M${depthX} ${y}v${d}m-6 0h12m-12 -${d}h12 M${x} ${widthY}h${w}m0 -6v12m-${w} -12v12`,
      {stroke:'#895139','stroke-width':2});
    caption(measurements,x+w/2,widthY-5,meters(w,'x'));
    caption(measurements,depthX-6,y+d/2,meters(d,'y'),{transform:`rotate(-90 ${depthX-6} ${y+d/2})`});
  }

  const wallDisplays = svg(scenePlan,'g',{'pointer-events':'none'});
  line(wallDisplays,`M${rearRight[0]-8} ${rearRight[1]+23}V${storeData.rearBoundary-21}`,
    {stroke:'#714b37','stroke-width':12,'stroke-dasharray':'30 13'});
  caption(wallDisplays,rearRight[0]-27,rearRight[1]+162,'袋装臭豆腐挂陈',{'text-anchor':'end','font-size':21});
  if (storage) {
    line(wallDisplays,`M${storageRight+10} ${storage.y+174}v170`,{stroke:'#254738','stroke-width':5});
    caption(wallDisplays,storageRight+25,storage.y+165,'长椅上方「长沙」艺术字',{'text-anchor':'start','font-size':19});
  }

  const dimensions = element('dimensions');
  const roomWidth = rearRight[0]-rearLeft[0];
  const roomDepth = frontRight[1]-rearRight[1];
  caption(dimensions,(rearLeft[0]+rearRight[0])/2,rearLeft[1]-92,`店内净宽约 ${meters(roomWidth,'x')} m`);
  line(dimensions,`M${rearLeft[0]} ${rearLeft[1]-65}H${rearRight[0]}`,{stroke:'#31564b','stroke-width':3});
  caption(dimensions,1140,(rearRight[1]+frontRight[1])/2,`店内进深约 ${meters(roomDepth,'y')} m`,
    {transform:`rotate(90 1140 ${(rearRight[1]+frontRight[1])/2})`});
  caption(dimensions,entry.x+entry.w/2,shutterY-72,`门头宽 ${meters(entry.w,'x')} m × 深 ${meters(entry.d,'y')} m`);

  const aisles = element('aisle-measurements');
  function clearance(x1,y1,x2,y2) {
    const vertical = x1===x2;
    line(aisles,`M${x1} ${y1}L${x2} ${y2}`,{stroke:'#236c78','stroke-width':3});
    caption(aisles,(x1+x2)/2+(vertical?63:0),(y1+y2)/2+(vertical?0:-10),
      `约 ${meters(Math.abs(vertical?y2-y1:x2-x1),vertical?'y':'x')} m`);
  }
  // 净距标注按「存在哪些构件」逐条判断：新门店没有同 ID 的构件时跳过，
  // 而不是对 undefined 取 .x 直接抛错。
  const island = fixture('08'), island07 = fixture('07'), cooler = fixture('02');
  const shelfLeft = fixture('09A'), shelfRight = fixture('06');
  const clearanceBetween = (ax, ay, bx, by) => {
    if ([ax, ay, bx, by].every(Number.isFinite)) clearance(ax, ay, bx, by);
  };
  if (island) {
    const aisleY = island.y + island.d / 2;
    if (shelfLeft) clearanceBetween(shelfLeft.x + shelfLeft.w, aisleY, island.x, aisleY);
    if (shelfRight) clearanceBetween(island.x + island.w, aisleY, shelfRight.x, aisleY);
    clearanceBetween(island.x + island.w / 2, storeData.rearBoundary, island.x + island.w / 2, island.y);
    if (island07) clearanceBetween(island07.x + island07.w / 2, island.y + island.d, island07.x + island07.w / 2, island07.y);
  }
  if (island07 && cooler) {
    clearanceBetween(island07.x + island07.w / 2, island07.y + island07.d, island07.x + island07.w / 2, cooler.y);
  }

  const schedule = element('info-panel');
  caption(schedule,1310,-500,'柜体与点位',{fill:'#1a1a1a','font-size':38,'text-anchor':'start','font-weight':700});
  storeData.fixtures.forEach((item,index)=>{
    const y = -420+index*105;
    caption(schedule,1310,y,item.name,{'text-anchor':'start',fill:'#1a1a1a','font-weight':700});
    caption(schedule,1310,y+36,itemLabel(item),{'text-anchor':'start',fill:'#5a5a5a','font-size':20});
    line(schedule,`M1310 ${y+58}H2008`,{stroke:'#cdd8cc','stroke-width':2});
  });

  const services = element('services');
  for (const {code,x,y,text,direction} of storeData.points) {
    const tint = direction ? '#63368a' : '#983c1b';
    if (direction) line(services,`M${x} ${y}l${direction.join(' ')}`,{
      stroke:tint,'stroke-width':3,'marker-end':'url(#camera-direction)'
    });
    svg(services,'use',{href:direction?'#camera-symbol':'#outlet-symbol',x,y,'data-point':code});
    const alignRight = x>850;
    const labelOffset = ({P01:22,P09:22,P02:-15,P12:20,C01:50,C02:50})[code] ?? 6;
    caption(services,x+(alignRight?-19:19),y+labelOffset,text,{
      'text-anchor':alignRight?'end':'start',fill:tint,stroke:'#fffdf7','stroke-width':5,
      'paint-order':'stroke','font-size':20,'font-weight':700
    });
  }
  const overhead = element('ceiling-layout');
  const tracks = storeData.tracks;
  for (const x of tracks.xs) {
    line(overhead,`M${x} ${tracks.start}v${tracks.length}`,{stroke:'#555b56','stroke-width':5,opacity:.8});
    for (let index=0;index<tracks.count;index++) {
      svg(overhead,'circle',{cx:x,cy:tracks.firstLamp+index*tracks.pitch,r:8,fill:'#e8cd97',stroke:'#555b56','stroke-width':2});
    }
  }
  for (const [name,x,y] of storeData.signs) {
    const width = storeData.signSize.width*storeData.scale.x;
    svg(overhead,'rect',{x:x-width/2,y:y-16,width,height:32,rx:5,fill:'#496359'});
    caption(overhead,x,y+7,name,{fill:'#fff','font-size':18});
  }
  element('lighting-notes').textContent = `天花高 ${storeData.roomHeight.toFixed(2)} m。轨道顶部离地 ${(storeData.roomHeight-tracks.drop).toFixed(2)} m，每排 ${tracks.count} 盏。商品吊牌横长 ${storeData.signSize.width.toFixed(2)} m、竖高 ${storeData.signSize.height.toFixed(2)} m、吊线长 ${storeData.signSize.drop.toFixed(2)} m，底边离地 ${(storeData.roomHeight-storeData.signSize.drop-storeData.signSize.height).toFixed(2)} m，可勾选「灯轨与吊牌」查看点位。`;

  const servicesToggle = input('services-toggle');
  function showServices() {
    element('services').style.display = servicesToggle.checked ? '' : 'none';
  }
  servicesToggle.addEventListener('change', showServices);
  showServices();
  const ceilingLayoutToggle = input('ceiling-layout-toggle');
  function showCeilingLayout() {
    element('ceiling-layout').style.display = ceilingLayoutToggle.checked ? '' : 'none';
  }
  ceilingLayoutToggle.addEventListener('change', showCeilingLayout);
  showCeilingLayout();
  element('dim').addEventListener('change', event => {
    for (const id of ['dimensions']) {
      element(id)!.style.display = (event.target as HTMLInputElement).checked ? '' : 'none';
    }
  });
  function showMeasurements() {
    const aisles = (document.querySelector<HTMLInputElement>('input[name=mode]:checked'))?.value === 'aisles';
    element('fixture-measurements').style.display = aisles ? 'none' : '';
    element('aisle-measurements').style.display = aisles ? '' : 'none';
  }
  for (const mode of document.querySelectorAll('input[name=mode]')) {
    mode.addEventListener('change', showMeasurements);
  }
  showMeasurements();
  function showNames() {
    const show = input('names').checked;
    const width = show ? 2068 : 1268;
    element('sheet').classList.toggle('hide-labels', !show);
    element('plan').setAttribute('viewBox', '0 -648 ' + width + ' 2980');
    element('plan')!.setAttribute('width', String(width));
  }
  element('names').addEventListener('change', showNames);
  showNames();
  // —— 分层：按「离地高度」把平面图切片 ——
  // 层高从数据里取（每个构件解析后的 baseElevation），不写死阈值：
  // 换一家店、改了柜子上墙高度，这里自动跟着变。
  const levels = [...new Set(storeData.fixtures
    .filter(item => !item.removed)
    .map(item => Math.round((Number(item.baseElevation) || 0) * 100) / 100))]
    .sort((a, b) => a - b);
  const layerSwitch = element('layer-switch');
  function applyLayer(level) {
    for (const group of document.querySelectorAll('#store-layout g[data-level]')) {
      const ghost = level !== null && Number(group.getAttribute('data-level')) !== level;
      group.classList.toggle('plan-ghost', ghost);
    }
    for (const host of document.querySelectorAll('#hotspots g[data-level]')) {
      const ghost = level !== null && Number(host.getAttribute('data-level')) !== level;
      host.classList.toggle('plan-ghost', ghost);
    }
    for (const button of layerSwitch.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String((button.dataset.level ?? '') === (level === null ? '' : String(level))));
    }
  }
  function layerButton(label, level) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.level = level === null ? '' : String(level);
    button.addEventListener('click', () => applyLayer(level));
    layerSwitch.append(button);
    return button;
  }
  layerButton('全部叠加', null);
  for (const level of levels) {
    const count = storeData.fixtures.filter(item => !item.removed
      && Math.round((Number(item.baseElevation) || 0) * 100) / 100 === level).length;
    // 标签直接写清"这一层的构件离地多高"，不猜它是底柜还是上柜。
    layerButton(level === 0 ? `落地 ${count} 件` : `离地 ${level.toFixed(2)} m ${count} 件`, level);
  }
  // 说明分层依据，避免误以为是"高度区间"
  layerSwitch.dataset.hint = '按构件离地高度（底标高）分组';
  applyLayer(null);

  const tip = element('component-tip');
  for (const rect of document.querySelectorAll('#hotspots :is(rect,polygon)')) {
    function showTip() {
      const bounds = rect.getBoundingClientRect();
      const heading = document.createElement('strong');
      heading.textContent = (rect as SVGRectElement).dataset.name ?? '';
      const details = document.createElement('span');
      const size = ((rect as SVGRectElement).dataset.info ?? '').match(/^(.*?(?: m))(?:[，。]|$)/);
      if (size) {
        const measure = document.createElement('span');
        measure.className = 'size';
        measure.textContent = size[1];
        details.textContent = ((rect as SVGRectElement).dataset.info ?? '').slice(size[0].length).trim();
        tip.replaceChildren(heading, measure, details);
      } else {
        details.textContent = (rect as SVGRectElement).dataset.info ?? '';
        tip.replaceChildren(heading, details);
      }
      tip.hidden = false;
      tip.style.left = Math.max(8, Math.min(bounds.right + 10, innerWidth - tip.offsetWidth - 8)) + 'px';
      tip.style.top = Math.max(8, Math.min(bounds.top, innerHeight - tip.offsetHeight - 8)) + 'px';
    }
    rect.addEventListener('pointerenter', showTip);
    rect.addEventListener('pointerleave', () => { tip.hidden = true; });
    rect.addEventListener('focus', showTip);
    rect.addEventListener('blur', () => { tip.hidden = true; });
    rect.addEventListener('click', showTip);
  }
  element('blend').addEventListener('input', event => {
    const value = Number((event.target as HTMLInputElement).value);
    element('original')!.hidden = value === 0;
    element('original')!.style.opacity = String(value / 100);
    (element('percent') as HTMLInputElement).value = value + '%';
  });
}
