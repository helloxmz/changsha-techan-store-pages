import {finishRoles, finishFields} from '../../data/colorScheme';
import {createFixtureResolver} from '../../domain/components/fixtureResolver';
import {createCatalogDrawer} from '../../domain/components/catalogDrawer';
import {createMachineDrawer} from '../../domain/components/machineDrawer';
import {createWallDrawer} from '../../domain/components/changshaWall';
import {createCatalogAppearance} from '../../domain/components/modelStyle';
import {createLayoutGeometry} from './storeLayoutGeometry';
import {createLayoutMath, planFrame} from './editor/layoutMath';
import {createFixtureStore} from './editor/persist';
import {createIndicatorLayer} from './editor/indicators';
import {createAlignActions} from './editor/alignActions';
import {createSelection} from './editor/selection';
import {createPointerController} from './editor/pointerController';
import {createElement} from 'react';
import {createStorage} from './structure/storage';
import {createIsland} from './structure/island';
import {createShell} from './structure/shell';
import {createSignPillars} from './structure/shopSign';
import {createShopSignBoard} from '../../domain/components/shopSignBoard';
import {FixtureView} from './components/Fixture';
import {StructureView} from './components/Structure';
import {mountModelCanvas} from '../../../src/components/ModelCanvas';
import brandLogoUrl from '../../assets/brand-logo.png';

import type {ComponentRecord, Fixture, ModelControls, ModelState, StoreData} from '../../types';

export interface RenderStoreModelOptions {
  controls: ModelControls;
  THREE: typeof import('three/webgpu');
  renderer: any;
  backend: string;
  loadEnhancedRendering: (renderer: any) => Promise<any>;
  storeData: StoreData;
  componentCatalog: ComponentRecord[];
  finishPresets: any[];
  modelPreferences: any;
}

export function renderStoreModel({
  controls, THREE, renderer, backend, loadEnhancedRendering,
  storeData, componentCatalog, finishPresets, modelPreferences,
}: RenderStoreModelOptions) {
  // 相机锚点快照的最近一次签名。必须在本函数最顶部声明：构造期（如
  // createCatalogAppearance 内部）就可能触发 draw()，届时中间位置的 let 仍在 TDZ。
  let capturedView;
  // 场景是否已经完成声明阶段。logo 是本地资源，可能在构造期就 onload，
  // 那时渲染状态还没初始化，提前 draw() 会抛 TDZ（"cannot access before initialization"）。
  let sceneReady = false;
  const resolveFixture = createFixtureResolver(componentCatalog);
  const componentById = new Map(componentCatalog.map(component => [component.id, component]));
  const {fixture, fixtureOutline, islandTierOutline} = createLayoutGeometry(storeData);
  storeData.fixtures = storeData.fixtures.map(item => {
    const resolved = resolveFixture(item, storeData.scale);
    // 记住原始字段：保存时只写回真正存在或被编辑的键，避免把组件标准规格固化进明细。
    Object.defineProperty(resolved, 'rawKeys', {
      value: new Set(Object.keys(item)), enumerable: false, configurable: true,
    });
    return resolved;
  });
  const host = document.querySelector<HTMLElement>('#viewport');
  const previewParams = new URLSearchParams(location.search);
  const previewComponent = previewParams.get('component-preview');
  const storePreview = previewParams.has('store-preview');
  if (previewComponent || storePreview) document.documentElement.classList.add('component-preview');
  const tip = document.querySelector<HTMLElement>('#tip');
  const fullPixelRatio = Math.min(devicePixelRatio,2);
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const {catalogMeshes, withCatalogFixture, registerCatalogMesh, applyCatalogStyles, showCatalogPreview, getPreviewScene} = createCatalogAppearance({
    THREE, scene, host, renderer, draw, applyFinishPalette,
    getPaletteMaterials: () => ({doorGreen, islandDoorGreen, worktopWood, shelfWood, wood, woodGrain, cabinetFinishRoles}),
    setPreviewCamera(view) {
      ({angle, elevation, span} = view);
      focusY = view.center.y;
      panOffset.set(view.center.x, 0, view.center.z);
    },
  });
  scene.background = new THREE.Color('#f3f4eb');
  scene.add(new THREE.HemisphereLight('#fffaf0', '#a2aaa3', previewComponent ? 2.1 : 1.35));
  const light = new THREE.DirectionalLight('#fff8eb', previewComponent ? 2.2 : 2.05);
  light.position.set(-4, 8, 5);
  scene.add(light);
  if (!previewComponent) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = backend === 'WebGPU' ? THREE.VSMShadowMap : THREE.PCFShadowMap;
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, {left:-7, right:7, top:7, bottom:-7, near:.5, far:22});
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.normalBias = .022;
    light.shadow.bias = -.0002;
  }
  let enhancedRenderer;
  let environment;
  const standardToneMapping = renderer.toneMapping;
  controls.actions.enhance = async enabled => {
    controls.update({busy: true});
    try {
      if (enabled && !enhancedRenderer) {
        controls.update({message: '正在加载画质增强…'});
        const effects = await loadEnhancedRendering({webgpu:backend === 'WebGPU'});
        enhancedRenderer = effects.createEnhancedRenderer(renderer, scene, camera);
        environment = effects.enableEnvironment(renderer, scene);
      }
      renderer.toneMapping = enabled && backend === 'WebGPU'
        ? THREE.ACESFilmicToneMapping : standardToneMapping;
      scene.environment = enabled ? environment.texture : null;
      controls.update({enhanced: enabled, message: ''});
      requestDraw();
    } catch (error) {
      resetEnhancement(error);
      requestDraw();
    } finally {
      controls.update({busy: false});
    }
  };
  function resetEnhancement(error) {
    console.error(error);
    enhancedRenderer?.dispose();
    environment?.dispose();
    enhancedRenderer = undefined;
    environment = undefined;
    scene.environment = null;
    renderer.toneMapping = standardToneMapping;
    controls.update({enhanced: false, message: '画质增强不可用，已恢复常规模式。'});
  }
  const camera = new THREE.OrthographicCamera();
  const surface = renderer.domElement;
  const target = new THREE.Vector3(0, .55, 0);
  const picking = [];
  const labels = new THREE.Group();
  const outlets = new THREE.Group();
  const cameras = new THREE.Group();
  const upper = new THREE.Group();
  const upperLabels = new THREE.Group();
  labels.add(upperLabels);
  scene.add(labels, outlets, cameras, upper);

  // 平面→世界换算的唯一来源：由 layout.footprint 推导原点，不写死具体门店坐标。
  const plan = planFrame(storeData);
  const X = plan.toWorldX;
  const Z = plan.toWorldZ;
  const wood = '#946640';
  const shelfWood = '#a77950';
  const worktopWood = '#a97d56';
  const woodColors = new Set([wood,shelfWood,worktopWood]);
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = grainCanvas.height = 512;
  const grainContext = grainCanvas.getContext('2d');
  const grainPixels = grainContext.createImageData(512,512);
  for (let y=0; y<512; y++) {
    for (let x=0; x<512; x++) {
      const bend = 4*Math.sin(y*.014+x*.041)+2*Math.sin(y*.034-x*.057);
      const fiber = x+bend;
      const tone = 222+11*Math.sin(x*.093+Math.sin(y*.011))
        +8*Math.sin(fiber*.39)+5*Math.sin(fiber*1.61)
        +3*Math.sin(x*18.731+y*5.639);
      const pixel = (y*512+x)*4;
      grainPixels.data.set([tone,tone,tone,255],pixel);
    }
  }
  grainContext.putImageData(grainPixels,0,0);
  const woodGrain = new THREE.CanvasTexture(grainCanvas);
  woodGrain.colorSpace = THREE.SRGBColorSpace;
  woodGrain.wrapS = woodGrain.wrapT = THREE.MirroredRepeatWrapping;
  woodGrain.anisotropy = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() ?? 4);
  const worktopGrainCanvas = document.createElement('canvas');
  worktopGrainCanvas.width = grainCanvas.width;
  worktopGrainCanvas.height = grainCanvas.height;
  const worktopGrainContext = worktopGrainCanvas.getContext('2d');
  worktopGrainContext.drawImage(grainCanvas,0,0);
  worktopGrainContext.fillStyle = 'rgba(222,222,222,.40)';
  worktopGrainContext.fillRect(0,0,worktopGrainCanvas.width,worktopGrainCanvas.height);
  const worktopGrain = new THREE.CanvasTexture(worktopGrainCanvas);
  worktopGrain.colorSpace = woodGrain.colorSpace;
  worktopGrain.wrapS = woodGrain.wrapS;
  worktopGrain.wrapT = woodGrain.wrapT;
  worktopGrain.anisotropy = woodGrain.anisotropy;

  const woodRoughness = new Map([[wood, .74], [shelfWood, .68], [worktopWood, .52]]);
  const color = (value, opacity=1) => new THREE.MeshStandardMaterial({
    color: value,
    map: value === worktopWood ? worktopGrain : woodColors.has(value) ? woodGrain : null,
    roughness: woodRoughness.get(value) ?? .85,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  });
  function mesh(geometry, material, parent, info) {
    const item = new THREE.Mesh(geometry, material);
    parent.add(item);
    registerCatalogMesh(item);
    if (info) {
      item.userData.info = info;
      picking.push(item);
    }
    return item;
  }
  // 同尺寸的立方体复用同一份几何：全场几百个 block 原本各建一份 BoxGeometry。
  // 几何本身不会被单独修改（描边用的是独立的 EdgesGeometry），共享是安全的。
  const boxGeometries = new Map();
  const cachedBoxGeometries = new Set();
  // 全场共用的贴图（木纹等）：释放某个构件的材质时绝不能把它们 dispose 掉。
  const sharedTextures = new Set([woodGrain, worktopGrain]);
  function boxGeometry(width, height, depth) {
    const key = width.toFixed(4) + '|' + height.toFixed(4) + '|' + depth.toFixed(4);
    let geometry = boxGeometries.get(key);
    if (!geometry) {
      geometry = new THREE.BoxGeometry(width, height, depth);
      boxGeometries.set(key, geometry);
      cachedBoxGeometries.add(geometry);
    }
    return geometry;
  }
  function block(x,y,w,d,base,height,shade,parent=scene,info='',opacity=1) {
    const item = mesh(boxGeometry(w/storeData.scale.x,height,d/storeData.scale.y),color(shade,opacity),parent,info);
    item.position.set(X(x+w/2),base+height/2,Z(y+d/2));
    return item;
  }
  function slab(points, holes, base, height, shade, info='', parent=scene) {
    function trace(path, vertices) {
      vertices.forEach(([x,y],index) => path[index ? 'lineTo' : 'moveTo'](X(x),-Z(y)));
      path.closePath();
      return path;
    }
    const shape = trace(new THREE.Shape(),points);
    shape.holes = holes.map(vertices => trace(new THREE.Path(),vertices));
    const item = mesh(new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}),color(shade),parent,info);
    item.rotation.x = -Math.PI/2;
    item.position.y = base;
    return item;
  }
  function badge(text,x,y,height,parent=labels,tint='#234638') {
    const bitmap = document.createElement('canvas');
    bitmap.height = 64;
    const ctx = bitmap.getContext('2d');
    const font = 'bold 32px system-ui, sans-serif';
    ctx.font = font;
    bitmap.width = Math.ceil(ctx.measureText(text).width+26);
    ctx.font = font;
    ctx.beginPath();
    ctx.roundRect(0,0,bitmap.width,64,15);
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text,bitmap.width/2,33);
    const texture = new THREE.CanvasTexture(bitmap);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false}));
    sprite.position.set(X(x),height,Z(y));
    sprite.scale.set(.21*bitmap.width/64,.21,1);
    sprite.renderOrder = 5;
    parent.add(sprite);
  }

  // 小仓库改为组件构建；墙体只依赖数据，不依赖组件返回值。
  const storageSpec = storeData.storage ?? {};
  const storageMetrics = (() => {
    const box = fixture('storage');
    return {storageFront: box ? box.y + box.d : 0, storageWallHeight: storageSpec.wallHeight ?? 2.40};
  })();
  const {storageFront, storageWallHeight} = storageMetrics;
  const storageLayer = new THREE.Group();
  storageLayer.name = 'structure:storage';
  scene.add(storageLayer);
  // createStorage 把几何直接画进 parent，返回值是量算数据而不是 Object3D，
  // 所以这里不回传（StructureView 只挂载 Object3D）。
  const buildStorage = (parent: any) => {
    createStorage({THREE, scene: parent, storeData, X, Z, block, mesh, color, fixture});
    return null;
  };
  // 门头墙垛仍是结构（不是可摆放家具）；招牌板已抽成组件 kind: 'shop-sign'，
  // 由 fixtures 摆放，这里只负责把它的画布接出来给品牌 logo 用。
  createSignPillars({scene, storeData, block});
  const drawSignBoard = createShopSignBoard({THREE, mesh, block, X, Z, storeData});
  let signBoard = null;
  // 冷柜/墙面标签要读"招牌标题字体"，它不该依赖招牌是否存在：
  // 这里备一个只提供字体的画布上下文。
  const titleFontArt = document.createElement('canvas').getContext('2d');
  titleFontArt.font = '700 308px "Songti SC", "Noto Serif CJK SC", "SimSun", serif';

  let drawCoolerLogo;
  const {drawChangshaWall, wallDisplayLogos} = createWallDrawer({THREE, X, Z, scene, storeData, mesh, color});
  const brandLogo = new Image();
  brandLogo.onload = () => {
    const logoCanvas = document.createElement('canvas');
    logoCanvas.width = brandLogo.width;
    logoCanvas.height = brandLogo.height;
    const logoArt = logoCanvas.getContext('2d');
    logoArt.drawImage(brandLogo,0,0);
    const {width,height} = logoCanvas;
    const pixels = logoArt.getImageData(0,0,width,height);
    let left = width, top = height, right = -1, bottom = -1;
    for (let offset=0; offset<pixels.data.length; offset+=4) {
      if (pixels.data[offset+3]<32) continue;
      const index = offset/4;
      const x = index%width;
      const y = Math.floor(index/width);
      left = Math.min(left,x);
      top = Math.min(top,y);
      right = Math.max(right,x);
      bottom = Math.max(bottom,y);
      const [red,green,blue] = pixels.data.subarray(offset,offset+3);
      if (red>green+35 && red>blue+35) continue;
      pixels.data.set([239,229,213],offset);
    }
    if (right<left) return;
    logoArt.putImageData(pixels,0,0);
    const cropWidth = right-left+1;
    const cropHeight = bottom-top+1;
    const signArt = signBoard?.art;
    const signPixelsPerMeter = signBoard?.pixelsPerMeter;
    const titleStart = signBoard?.titleStart ?? 0;
    if (!signArt || !signPixelsPerMeter) return;   // 没有摆放招牌板时跳过
    const logoHeight = .34*signPixelsPerMeter;
    const logoWidth = logoHeight*cropWidth/cropHeight;
    signArt.drawImage(logoCanvas,left,top,cropWidth,cropHeight,
      titleStart-logoWidth+.04*signPixelsPerMeter,.23*signPixelsPerMeter,logoWidth,logoHeight);
    for (const updateLogo of wallDisplayLogos) updateLogo(brandLogo,left,top,cropWidth,cropHeight);
    drawCoolerLogo?.(logoCanvas,left,top,cropWidth,cropHeight);
    signBoard.texture.needsUpdate = true;
    // 首帧会带上这次贴图更新，所以未就绪时不必抢先绘制。
    if (sceneReady) draw();
  };
  brandLogo.src = brandLogoUrl;
  const storefront = storeData.storefront;
  if (storefront?.labelHeight) {
    badge('01 卷帘门', storefront.x + storefront.w / 2, storefront.y + storefront.d, storefront.labelHeight);
  }

  const {base:lowerHeight,upper:upperHeight,openDisplay} = storeData.cabinets;
  const doorGreen = '#254738';
  const islandDoorGreen = '#244639';
  const cabinetFinishRoles = new Map();
  const trimMaterial = new THREE.LineBasicMaterial({color:doorGreen});
  function outline(item) {
    const edges = new THREE.EdgesGeometry(item.geometry);
    item.add(new THREE.LineSegments(edges,trimMaterial));
  }


  function lowerDoors(x,y,w,d,left,detail,finish=doorGreen) {
    const bays = Math.ceil(d/155);
    const panelDepth = d/bays;
    const faces = left===null ? [x,x+w-4] : [left ? x+w-4 : x];
    block(x,y,w,d,0,.065,wood,scene,detail);
    for (const face of faces) for (let bay=0; bay<bays; bay++) {
      block(face,y+bay*panelDepth+4,4,panelDepth-8,.065,.55,finish,scene,detail);
    }
  }

  function giftBags(x,y,topWidth,d,left,parent) {
    const bagWidth = .34;
    const bagHeight = .20;
    const bagDepth = .10;
    const bodyHeight = .16;
    const pitch = .41;
    const count = Math.floor((d/storeData.scale.y+.04)/pitch);
    const top = lowerHeight+upperHeight;
    const bodyX = X(x+topWidth/2);
    const aisle = left ? 1 : -1;
    const bagInfo = '柜顶礼品袋 · 高 0.20 m（含提手），宽 0.34 m，深度暂按 0.10 m 示意。';
    const bagRed = color('#b85d55');
    const handleMaterial = color('#d2b27a');
    const lip = Math.min(.003,(bagHeight-bodyHeight)/4);
    for (let index=0; index<count; index++) {
      const z = Z(y+d/2)+(index-(count-1)/2)*pitch;
      const bag = mesh(new THREE.BoxGeometry(bagDepth,bodyHeight,bagWidth),
        bagRed,parent,bagInfo);
      bag.position.set(bodyX,top+bodyHeight/2,z);
      const rim = mesh(new THREE.BoxGeometry(.001,.006,.17),handleMaterial,parent,bagInfo);
      rim.position.set(bodyX+aisle*(bagDepth/2+.001),top+.092,z);
      for (const side of [-1,1]) {
        const hx = bodyX+side*bagDepth*.36;
        const handle = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(hx,top+bodyHeight,z-.065),
          new THREE.Vector3(hx,top+bodyHeight+2*(bagHeight-bodyHeight-lip),z),
          new THREE.Vector3(hx,top+bodyHeight,z+.065)
        );
        mesh(new THREE.TubeGeometry(handle,16,lip,6,false),handleMaterial,parent,bagInfo);
      }
    }
  }

  interface ShelvesGrid {
    panelThickness: number; clearWidth: number; columns: number;
    rows?: number; clearHeight?: number; [key: string]: any;
  }
  interface ShelvesOptions {
    slanted?: boolean; columns?: number; openBottom?: number;
    grid?: ShelvesGrid | false; [key: string]: any;
  }
  function displayShelves(x: number, y: number, w: number, d: number, left: boolean, parent: any, detail?: string,
    {slanted = false, columns = 1, openBottom = 0, grid = false as ShelvesGrid | false}: ShelvesOptions = {}) {
    const back = left ? x : x+w-5;
    const backPanel = block(back,y,5,d,lowerHeight,upperHeight,wood,parent,detail);
    cabinetFinishRoles.set(backPanel.material, "displayBack");
    const topWidth = slanted ? 56 : w;
    const shelfThickness = .035;
    const sideThickness = grid ? grid.panelThickness*storeData.scale.y : 5;
    const cellWidth = grid ? grid.clearWidth*storeData.scale.y : 0;
    const gridSpan = grid ? grid.columns*cellWidth+(grid.columns+1)*sideThickness : d;
    const border = (d-gridSpan)/2;
    const dividers = grid
      ? Array.from({length:grid.columns+1},(_,index)=>[y+border+index*(cellWidth+sideThickness),sideThickness])
      : [[y,sideThickness],...Array.from({length:columns-1},(_,index)=>
        [y+d*(index+1)/columns-sideThickness/2,sideThickness]),[y+d-sideThickness,sideThickness]];
    const sides = grid ? dividers.map(([end,thickness],index)=>[
      index===0 ? y : end,
      thickness+(index===0 || index===dividers.length-1 ? border : 0)
    ]) : dividers;
    for (const [end,thickness] of sides) {
      if (!slanted) {
        const offset = end !== y && end !== y+d-sideThickness ? openBottom : 0;
        block(x,end,w,thickness,lowerHeight+offset,upperHeight-offset,wood,parent,detail);
        continue;
      }
      const profile = new THREE.Shape();
      profile.moveTo(X(x),lowerHeight);
      profile.lineTo(X(x+w),lowerHeight);
      profile.lineTo(X(x+topWidth),lowerHeight+upperHeight);
      profile.lineTo(X(x),lowerHeight+upperHeight);
      profile.closePath();
      const side = mesh(new THREE.ExtrudeGeometry(profile,{depth:thickness/storeData.scale.y,bevelEnabled:false}),
        color(wood),parent,detail);
      side.position.z = Z(end);
    }
    const shelfCount = grid ? grid.rows+1 : openBottom ? 4 : 5;
    const shelfPitch = grid ? grid.clearHeight+shelfThickness : (upperHeight-openBottom-shelfThickness)/(shelfCount-1);
    for (let index=0; index<shelfCount; index++) {
      const level = openBottom+index*shelfPitch;
      const depth = w+(topWidth-w)*(level+shelfThickness)/upperHeight;
      const shelf = block(x,y+border,depth,gridSpan,lowerHeight+level,shelfThickness,shelfWood,parent,detail);
      cabinetFinishRoles.set(shelf.material, "displayShelf");
    }
    if (grid) {
      const start = shelfPitch*(shelfCount-1)+shelfThickness;
      const frontX = level => X(x+w+(topWidth-w)*level/upperHeight);
      const corners = [
        [frontX(start),lowerHeight+start,Z(y+border)],
        [frontX(start),lowerHeight+start,Z(y+d-border)],
        [frontX(upperHeight),lowerHeight+upperHeight,Z(y+d-border)],
        [frontX(upperHeight),lowerHeight+upperHeight,Z(y+border)]
      ];
      const fascia = new THREE.BufferGeometry();
      fascia.setAttribute('position',new THREE.Float32BufferAttribute(corners.flat(),3));
      fascia.setIndex([0,2,1,0,3,2]);
      fascia.computeVertexNormals();
      fascia.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
      const finish = color(wood);
      finish.side = THREE.DoubleSide;
      mesh(fascia,finish,parent,detail);
    }
    if (!previewComponent) giftBags(x,y,topWidth,d,left,parent);
  }

  const catalogPreviewFixture = previewComponent && componentById.has(previewComponent)
    ? resolveFixture({
      id: componentById.get(previewComponent).kind === 'tiered-island' ? '08' : previewComponent,
      componentId: previewComponent,
      info: '组件库标准规格',
      x: plan.ORIGIN.x,
      y: plan.ORIGIN.y
    }, storeData.scale)
    : null;
  const drawCatalogMachine = createMachineDrawer({THREE, X, Z, scene, storeData, mesh, color, wood, worktopWood, doorGreen});
  const drawCatalogFixtures = createCatalogDrawer({
    THREE, X, Z, scene, storeData, mesh, color, wood, worktopWood, shelfWood, doorGreen, islandDoorGreen,
    withCatalogFixture, drawChangshaWall, drawCatalogMachine, badge, displayShelves, upper, upperLabels, openDisplay,
    lowerHeight, lowerDoors, block, cabinetFinishRoles, signArt: titleFontArt, previewComponent,
    drawSignBoard,
    setSignBoardParts(parts) { signBoard = parts; },
    setCoolerLogo(callback) { drawCoolerLogo = callback; },
  });
  function releaseIfReplayable(f: Fixture) {
    if (!f.componentId || IMPERATIVE_KINDS.has(f.kind)) {
      const group = fixtureGroups.get(f);
      if (group) group.visible = false;
      return;
    }
    disposeFixtureResources(f);
  }

  // 删除构件时真正释放 GPU 资源：几何、材质、画布贴图，以及各索引里的引用。
  // 只释放「能按组件重新画出来」的构件，撤销时由 restoreSnapshot 重建；
  // 岛台、小仓库、门头这些专属结构没有重放入口，保持原来的隐藏策略。
  function disposeFixtureResources(f: Fixture) {
    const group = fixtureGroups.get(f);
    if (!group) return;
    group.visible = false;
    group.removeFromParent();
    const freed = new Set();
    group.traverse((item: any) => {
      // 选中标记用的是共享的 markerGeometry / markerFill，删一个柜子不能把它们带走。
      if (!item.isMesh || item.userData.noPick) return;
      const geometry = item.geometry;
      // 缓存复用的立方体几何和共享标记几何都归全场所有，不在这里释放。
      if (geometry && !cachedBoxGeometries.has(geometry)
        && geometry !== markerGeometry && geometry !== markerEdges) geometry.dispose();
      const material = item.material;
      if (!material || freed.has(material) || material === markerFill || material === markerLine) return;
      const owners = materialOwners.get(material);
      if (owners && owners.size > 1) {
        // 还有别的构件用这份材质：只把它从本构件的归属里摘掉，不 dispose。
        owners.delete(f);
        return;
      }
      freed.add(material);
      // 木纹等全局贴图不能跟着材质一起释放。
      if (material.map && !sharedTextures.has(material.map)) material.map.dispose();
      material.dispose();
      materialOwners.delete(material);
      finishMaterials.delete(material);
    });
    for (const [mesh, owner] of [...meshToFixture]) if (owner === f) meshToFixture.delete(mesh);
    fixtureGroups.delete(f);
    markerByFixture.delete(f);
    catalogMeshes.delete(f);
  }

  // 撤销删除时按组件重新画一遍（删除已经释放了资源）。
  function rebuildFixture(f: Fixture) {
    if (fixtureGroups.has(f)) return;
    drawCatalogFixtures([f]);
    const group = wrapFixture(f);
    if (group) fixtureLayer.add(group);
    // 重建出来的是全新材质：必须重新登记饰面、重跑配色与阴影，
    // 否则撤销回来的柜子颜色和投影会和删除前不一致。
    if (group) collectFinishMaterials(group);
    applyFinishPalette();
    applyShadowFlags();
  }

  // 选中时在地面画一块脚印，斜视下比细线框更醒目。
  const markerGeometry = new THREE.PlaneGeometry(1, 1);
  const markerFill = new THREE.MeshBasicMaterial({
    color: '#c8551f', transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide,
  });
  const markerEdges = new THREE.EdgesGeometry(markerGeometry);
  const markerLine = new THREE.LineBasicMaterial({color: '#c8551f', depthTest: false, transparent: true});
  const markerByFixture = new Map();

  function createFixtureMarker(f) {
    const marker = new THREE.Group();
    const width = f.w / storeData.scale.x;
    const depth = f.d / storeData.scale.y;
    for (const item of [new THREE.Mesh(markerGeometry, markerFill), new THREE.LineSegments(markerEdges, markerLine)]) {
      item.rotation.x = -Math.PI / 2;
      item.scale.set(width, depth, 1);
      item.position.y = .09;
      item.renderOrder = 5;
      item.userData.noPick = true;
      marker.add(item);
    }
    marker.visible = false;
    return marker;
  }

  // 每个组件库构件包进独立 Group：锚点取平面中心，拖动与旋转只改这一个变换。
  const fixtureGroups = new Map();
  const meshToFixture = new Map();
  const materialOwners = new Map();
  const fixtureCenter = f => new THREE.Vector3(X(f.x + f.w / 2), 0, Z(f.y + f.d / 2));

  function wrapFixture(f) {
    const entries = catalogMeshes.get(f);
    if (!entries?.length) return undefined;
    const center = fixtureCenter(f);
    const group = new THREE.Group();
    group.name = 'fixture:' + f.id;
    group.position.copy(center);
    group.rotation.y = THREE.MathUtils.degToRad(Number(f.rot) || 0);
    scene.add(group);
    for (const {mesh: item} of entries) {
      if (item.parent === upper) item.userData.upperLayer = true;
      // attach 而不是 add：设备类构件画在自己的子 Group 里（局部坐标），
      // 直接 sub(center) 会把它们挪到错误位置。attach 会保留世界变换。
      group.attach(item);
      meshToFixture.set(item, f);
      const material = item.material;
      if (material?.isMeshStandardMaterial) {
        const owners = materialOwners.get(material) ?? new Set();
        owners.add(f);
        materialOwners.set(material, owners);
        if (!item.userData.highlight) {
          item.userData.highlight = {
            material, emissive: material.emissive?.clone(), intensity: material.emissiveIntensity,
          };
        }
      }
    }
    fixtureGroups.set(f, group);
    if (!previewComponent) {
      const marker = createFixtureMarker(f);
      group.add(marker);
      markerByFixture.set(f, marker);
    }
    return group;
  }

  // 除岛台外，所有柜体都交给 <FixtureView> 构建。岛台由 <StructureView> 调结构工厂绘制，
  // 画完仍走 wrapFixture() 包成独立 Group，所以它依旧可选中、拖动、旋转。
  const IMPERATIVE_KINDS = new Set(['tiered-island']);
  const componentFixtures: Fixture[] = [];

  function buildFixtureGroup(f: Fixture) {
    drawCatalogFixtures([f]);
    const group = wrapFixture(f);
    if (group) fixtureLayer.add(group);   // wrapFixture 默认挂 scene，这里移到柜体层
    return group;
  }

  // 柜体层：组件把几何挂到这里，位置与原先「按序画进 scene」一致，
  // 透明材质（玻璃冷柜）的混合次序才不会变。
  const fixtureLayer = new THREE.Group();
  fixtureLayer.name = 'fixtures';
  scene.add(fixtureLayer);

  // 需要柜体组件接管的柜体；门店专属结构（岛台、门头、小仓库）仍由命令式绘制。
  function collectComponentFixtures(fixtures) {
    componentFixtures.length = 0;
    for (const f of fixtures) {
      const editable = Boolean(f.componentId) && !IMPERATIVE_KINDS.has(f.kind);
      if (editable) {
        componentFixtures.push(f);
        continue;
      }
      // 门头、小仓库没有 componentId，抽屉按 kind 画进场景；
      // 岛台由抽屉按 kind 跳过（kind === 'tiered-island'），由结构组件负责。
      drawCatalogFixtures([f]);
      wrapFixture(f);
    }
  }
  collectComponentFixtures(previewComponent ? (catalogPreviewFixture ? [catalogPreviewFixture] : []) : storeData.fixtures);
  const storageBox = fixture('storage');
  if (storageBox) {
    const spec = storeData.storage ?? {};
    const labelAt = spec.labelAt ?? [storageBox.x + storageBox.w / 2, storageBox.y + storageBox.d / 2];
    badge('小仓库', labelAt[0], labelAt[1], spec.labelHeight ?? 2.54);
  }
  // 外壳（地坪、墙基、天花、墙面、吊牌、射灯、总高标注）由结构工厂统一构建。
  const shell = createShell({
    THREE, scene, storeData, X, Z, mesh, block, color, slab, badge, picking, renderer,
    previewComponent, doorGreen, controls, storageFront, storageWallHeight,
  });
  const {ceiling, leftWall, rightWall, productSigns, trackLights, heightGuide} = shell;

  // 岛台：结构组件，几何画进独立层级，构建时机交给 <StructureView>。
  const islandLayer = new THREE.Group();
  islandLayer.name = 'structure:island';
  scene.add(islandLayer);
  const islandFixture = previewComponent ? catalogPreviewFixture : fixture('08');
  const buildIsland = (parent: any) => {
    const built = createIsland({
      THREE, layer: parent, storeData, X, Z, mesh, color, slab, outline, badge,
      withCatalogFixture, fixtureOutline, islandTierOutline,
      wood, shelfWood, worktopWood, doorGreen, cabinetFinishRoles,
      ring: islandFixture,
      wrap: previewComponent ? null : (ring: Fixture) => {
        const group = wrapFixture(ring);
        if (group) parent.add(group);
        return group;
      },
    });
    // 岛台在挂载后才建，饰面登记要在这里补一次，否则换配色时它不跟预设走。
    collectFinishMaterials(parent);
    return built;
  };

  for (const item of storeData.points) {
    const {code,x,y,text,direction} = item;
    const cameraPoint = code.startsWith('C');
    const tint = cameraPoint ? '#673d90' : '#a3431d';
    const level = cameraPoint ? 2.30 : .12;
    const parent = cameraPoint ? cameras : outlets;
    const symbol = mesh(new THREE.SphereGeometry(.055,16,12),color(tint),parent,text+' · 安装标高待定');
    symbol.position.set(X(x),level,Z(y));
    badge(code,x,y,level+.14,parent,tint);
    if (direction) {
      const heading = new THREE.Vector3(direction[0]/storeData.scale.x,-12/storeData.scale.y,direction[1]/storeData.scale.y).normalize();
      parent.add(new THREE.ArrowHelper(heading,symbol.position,.43,tint,.12,.08));
    }
  }

  // 视野下限：按「当前视角下内容实际占多大」反算需要的垂直跨度。
  // 不能用"半对角线 ÷ 宽高比"——竖屏时那样会把画面缩得过小（模型只占一半宽）。
  // 正确做法是把内容角点投到相机的屏幕平面上：right/up 两个方向的投影极值
  // 就是需要的半宽/半高，再按画布宽高比换算成垂直跨度。
  function contentFrame(angleValue, elevationValue) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const add = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    };
    for (const [x, y] of storeData.footprint ?? []) add(x, y);
    for (const f of storeData.fixtures) {
      if (f.removed) continue;
      add(f.x, f.y);
      add(f.x + (f.w || 0), f.y + (f.d || 0));
    }
    if (!Number.isFinite(minX)) return null;
    // 平面坐标 → 世界（米）。y 方向是进深，落在世界 Z 上。
    const toWorld = (px, py) => new THREE.Vector3(
      (px - plan.ORIGIN.x) / storeData.scale.x, 0, (py - plan.ORIGIN.y) / storeData.scale.y);
    // 相机基向量（与 draw() 里一致：从 18 距离看向 target）
    const dir = new THREE.Vector3(
      Math.cos(elevationValue) * Math.sin(angleValue),
      Math.sin(elevationValue),
      Math.cos(elevationValue) * Math.cos(angleValue));
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    let halfW = 0, halfH = 0;
    for (const [px, py] of [[minX, minY], [minX, maxY], [maxX, minY], [maxX, maxY]]) {
      const p = toWorld(px, py);
      halfW = Math.max(halfW, Math.abs(p.dot(right)));
      halfH = Math.max(halfH, Math.abs(p.dot(up)));
    }
    return {halfW, halfH};
  }

  // 第 5 位 fitAll：这个视角是否要"装下全店（含门头外的招牌）"。
  // 入口/店尾是特写，保持各自的近景 span，不能被整店取景顶掉。
  const views = {
    overview:[.63,.98,11.8,.5,true],
    entrance:[.055,.025,4.85,1.56,false],
    rear:[Math.PI+.23,.72,10,.5,false],
    top:[0,Math.PI/2-.002,11.7,.55,true]
  };
  const savedSettings = modelPreferences.settings;
  let angle,elevation,span,focusY,currentView;
  function saveSettings() {
    if (previewComponent || storePreview || controls.getSnapshot().palette === ':preview') return;
    try {
      modelPreferences.save({
        palette:controls.getSnapshot().palette,
        toggles:controls.getSnapshot().toggles,
        view:currentView,
        camera:[angle,elevation,span,...panOffset.toArray()],
      });
    } catch {
      // Storage can be disabled or full.
    }
  }
  const panOffset = new THREE.Vector3();
  let renderedWidth = 0;
  let renderedHeight = 0;
  let renderedPixelRatio = 0;
  let pendingFrame = 0;
  function requestDraw() {
    invalidateAnchorsIfMoved();
    if (!pendingFrame) pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      draw();
    });
  }
  let advanceModelFrame;
  function viewSignature() {
    return [angle, elevation, span, focusY, ...panOffset.toArray(), host.clientWidth, host.clientHeight].join(',');
  }
  function invalidateAnchorsIfMoved() {
    if (capturedView === undefined || capturedView === viewSignature()) return;
    capturedView = undefined;
    controls.update({anchorCaptureId: null});
  }
  function draw() {
    invalidateAnchorsIfMoved();
    // 取整：分数尺寸会让缓冲区与 CSS 尺寸来回相差 0.5px，移动端容易形成反复 resize。
    const width = Math.round(host.clientWidth);
    const height = Math.round(host.clientHeight);
    if (!width || !height) return;
    const pixelRatio = fullPixelRatio;
    if (width !== renderedWidth || height !== renderedHeight || pixelRatio !== renderedPixelRatio) {
      if (renderer.isWebGPURenderer) {
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(width, height, false);
      } else {
        renderer.setDrawingBufferSize(width,height,pixelRatio);
      }
      renderedWidth = width;
      renderedHeight = height;
      renderedPixelRatio = pixelRatio;
    }
    const bounds = storePreview ? span * Math.max(1, 1.25 * height / width) : span;
    camera.left=-bounds*width/height/2;
    camera.right=-camera.left;
    camera.top=bounds/2;
    camera.bottom=-camera.top;
    camera.near=.05;
    camera.far=80;
    camera.updateProjectionMatrix();
    target.set(0,focusY,0).add(panOffset);
    camera.position.set(18*Math.cos(elevation)*Math.sin(angle),18*Math.sin(elevation),18*Math.cos(elevation)*Math.cos(angle)).add(target);
    camera.lookAt(target);
    advanceModelFrame?.();
  }
  function renderModelFrame() {
    if (controls.getSnapshot().enhanced && enhancedRenderer) {
      const outputColorSpace = renderer.outputColorSpace;
      const xrEnabled = renderer.xr.enabled;
      try {
        if (enhancedRenderer.inputBuffer) {
          const buffer = enhancedRenderer.inputBuffer;
          if (buffer.width !== renderer.domElement.width || buffer.height !== renderer.domElement.height) {
            enhancedRenderer.setSize(renderedWidth, renderedHeight, false);
          }
        }
        enhancedRenderer.render();
        return;
      } catch (error) {
        renderer.setRenderTarget(null);
        renderer.outputColorSpace = outputColorSpace;
        renderer.xr.enabled = xrEnabled;
        resetEnhancement(error);
      }
    }
    renderer.render(getPreviewScene() ?? scene, camera);
  }
  controls.actions.captureAnchors = async () => {
    const {captureSpatialAnchors} = await import('../spatialAnchors');
    if (disposed || !advanceModelFrame || !host.clientWidth || !host.clientHeight) {
      throw new Error('三维画布尚未就绪。');
    }
    const images = captureSpatialAnchors({renderer, scene, camera, redraw: draw});
    const id = new Date().toISOString().replace(/[:.]/g, '-');
    capturedView = viewSignature();
    controls.update({anchorCaptureId: id});
    return {...images, id};
  };
  function setView(view) {
    currentView=view;
    [angle,elevation,span,focusY]=views[view];
    panOffset.set(0,0,0);
    tip.hidden=true;
    // 竖屏时水平视野 = span × (w/h)，所以垂直 span 至少要 2×半对角 / 宽高比。
    // 原来的常量 4.8 是按本店门店轮廓估的，装不下门头外的招牌（实测手机端差 0.2 m 就被裁）。
    if (views[view]?.[4]) {
      const frame = contentFrame(angle, elevation);
      const ratio = host.clientWidth / host.clientHeight || 1;
      // 垂直跨度要同时满足：装下内容高度，以及 内容宽度 / 宽高比
      const needed = frame
        ? Math.max(frame.halfH * 2, (frame.halfW * 2) / ratio) * 1.06
        : 4.8;
      span = Math.max(span, needed);
    }
    controls.update({view});
    draw();
  }
  controls.actions.view = view => { setView(view); saveSettings(); };
  const groups = {labels, outlets, cameras, upper, 'room-height': heightGuide, 'left-wall': leftWall, 'right-wall': rightWall,
    ceiling, 'track-lights': trackLights, 'product-signs': productSigns};
  function setLayer(id, visible) {
    const group = groups[id];
    group.visible = visible;
    if (group === upper) {
      upperLabels.visible = visible;
      // 上柜网格已挂到各自构件的 Group 下，跟着图层一起显隐。
      for (const [fixtureItem, fixtureGroup] of fixtureGroups) {
        if (fixtureItem.removed) continue;
        fixtureGroup.traverse(item => { if (item.userData.upperLayer) item.visible = visible; });
      }
    }
    if (group === trackLights) group.traverse(item => { if (item.isLight) item.visible = visible; });
  }
  const toggles = {...controls.getSnapshot().toggles};
  for (const id of Object.keys(groups)) {
    const saved = savedSettings?.toggles?.[id] ??
      ((id === 'outlets' || id === 'cameras') ? savedSettings?.toggles?.services : undefined);
    if (typeof saved === 'boolean') toggles[id] = saved;
    setLayer(id, toggles[id]);
  }
  controls.update({toggles});
  controls.actions.layer = (id, visible) => {
    setLayer(id, visible);
    controls.update({toggles: {...controls.getSnapshot().toggles, [id]: visible}});
    tip.hidden = true;
    draw();
    saveSettings();
  };
  // ── 编辑模式：拖动、旋转、增删组件库构件 ─────────────────────────────
  // 平面坐标不是毫米：1 单位 ≈ 3.93 mm（x）/ 3.73 mm（y），统一按 storeData.scale 换算。
  // 纯布局计算抽到 editor/layoutMath.ts，这里解构回同名，下游代码不用改。
  const fixtureStore = createFixtureStore({storeData});
  const layoutMath = createLayoutMath({
    storeData,
    isPlaced: fixture => fixtureGroups.has(fixture),
  });
  const {
    toMetersX, toMetersY, mmToUnitsX, mmToUnitsY,
    SNAP_X, SNAP_Y, NUDGE_X, NUDGE_Y, NUDGE_FINE_X, NUDGE_FINE_Y,
    VERTICAL_TOLERANCE, OVERLAP_TOLERANCE,
    AISLE_HINT, EQUAL_TOLERANCE,
    rotatedHalf, fixtureReachable, clampCenter,
    verticalRange, planBox, findBlocker, isFreeCenter,
    summarize,
  } = layoutMath;

  const indicators = createIndicatorLayer({
    THREE, scene, camera, surface: renderer.domElement, renderer, storeData,
    previewComponent, X, Z, math: layoutMath,
    isPlaced: fixture => fixtureGroups.has(fixture),
    getSelected: () => edit.selected,
  });
  const {
    alignToGuides, drawGuides, setGridMode, floorGrid, guideVertical, guideHorizontal, landingStrips, landingMaterial,
    predictLanding, updateLanding, hideLanding,
    updateGroupBox, hideGroupBox, buildMeasureLabels,
  } = indicators;

  const edit = {active: false, selected: null, labelsVisible: true};
  const selectionBox = new THREE.Box3();
  const selectionHelper = new THREE.Box3Helper(selectionBox, new THREE.Color('#c8551f'));
  selectionHelper.visible = false;
  selectionHelper.material.depthTest = false;
  selectionHelper.renderOrder = 6;
  scene.add(selectionHelper);

  const toWorld = (cx, cy) => new THREE.Vector3(plan.toWorldX(cx), 0, plan.toWorldZ(cy));
  const {toPlanX, toPlanY} = plan;


  // 旋转 90° 的整数倍时平面包围盒的长宽互换。

  // 中心与四个收缩后的角点都要落在店内，允许柜体贴墙，但不允许整件穿出。

  // 拖到墙边时贴着墙滑动，而不是整件拒绝：先把中心夹回店内包围盒，再处理 L 形缺口。


  // 真实高度参与碰撞：每种构件给出底标高，只有垂直区间真正重叠才算撞。
  // 上柜（05A/06A）从 0.70 m 起、真空机坐在机架上、接油槽挂在腊肉架内。
  // 接油槽是挂在腊肉架里的配件；长沙主题墙是贴墙饰面，两者都不参与碰撞。



  // 返回挡路的构件；没有则 null。平面相交 + 垂直区间相交才算重叠。


  // 从 from 到 to 沿直线二分，找最远的可放置点：撞到柜子或墙就贴住停下。



  // 拖动时量四边到最近邻件（含墙）的净距，投影成屏幕标签。


  // 选中两件时给出净距（负值表示重叠），面板据此显示。
  function selectionGap() {
    const items = [...selection].filter(f => fixtureGroups.has(f) && !f.removed);
    if (items.length !== 2) return null;
    const [a, b] = items;
    const boxA = planBox(a, a.x + a.w / 2, a.y + a.d / 2);
    const boxB = planBox(b, b.x + b.w / 2, b.y + b.d / 2);
    const gapX = Math.max(boxB.minX - boxA.maxX, boxA.minX - boxB.maxX);
    const gapY = Math.max(boxB.minY - boxA.maxY, boxA.minY - boxB.maxY);
    // 上下叠放（垂直区间不相交）时平面负值没有意义，单独标记。
    const rangeA = verticalRange(a);
    const rangeB = verticalRange(b);
    const stacked = Math.min(rangeA.max, rangeB.max) - Math.max(rangeA.min, rangeB.min) <= VERTICAL_TOLERANCE;
    return {x: toMetersX(gapX), y: toMetersY(gapY), stacked};
  }

  // 只有组件库构件可编辑；门头、小仓库、岛台属于门店专属结构。
  function publishFixtures(markDirty = true) {
    const patch: Partial<ModelState> = {
      fixtures: storeData.fixtures.filter(f => !f.removed && fixtureGroups.has(f)).map(summarize),
      selectionGap: selectionGap(),
    };
    if (markDirty) patch.layoutDirty = true;
    else patch.layoutDirty = false;
    controls.update(patch);
  }

  // 撤销/重做：只记录摆放状态，网格对象不重建，恢复时改回变换与显隐即可。
  const history: ReturnType<typeof fixtureSnapshot>[] = [];
  const future: ReturnType<typeof fixtureSnapshot>[] = [];
  function fixtureSnapshot() {
    return storeData.fixtures.map(f => ({
      id: f.id, x: f.x, y: f.y, rot: Number(f.rot) || 0, removed: Boolean(f.removed),
    }));
  }
  function syncHistoryState() {
    controls.update({canUndo: history.length > 0, canRedo: future.length > 0});
  }
  function pushHistory(snapshot?: ReturnType<typeof fixtureSnapshot>) {
    history.push(snapshot ?? fixtureSnapshot());
    if (history.length > 60) history.shift();
    future.length = 0;
    syncHistoryState();
    pruneRemovedFixtures();
  }

  // 已删构件只在「还可能被撤销回来」时才需要保留。历史裁掉 60 步之后，
  // 再从 fixtures 里清掉这些不可达的条目，否则一次长会话会一直累积。
  function pruneRemovedFixtures() {
    const reachable = new Set<string>();
    for (const snapshot of [...history, ...future]) {
      for (const item of snapshot) if (!item.removed) reachable.add(item.id);
    }
    for (const f of storeData.fixtures) if (!f.removed) reachable.add(f.id);
    const kept = storeData.fixtures.filter(f => !f.removed || reachable.has(f.id));
    if (kept.length !== storeData.fixtures.length) storeData.fixtures = kept;
  }
  function restoreSnapshot(snapshot: ReturnType<typeof fixtureSnapshot>) {
    const saved = new Map(snapshot.map(item => [item.id, item]));
    for (const f of storeData.fixtures) {
      const group = fixtureGroups.get(f);
      const item = saved.get(f.id);
      if (!item) {
        // 快照里没有 = 这次新增的构件，撤销时收起
        f.removed = true;
        if (group) group.visible = false;
        continue;
      }
      f.x = item.x;
      f.y = item.y;
      f.rot = item.rot;
      f.removed = item.removed;
      // 删除时释放过资源：撤销/重做要把它按组件重新画出来。
      if (!f.removed && !fixtureGroups.has(f)) rebuildFixture(f);
      const live = fixtureGroups.get(f);
      if (!live) continue;
      live.position.copy(toWorld(f.x + f.w / 2, f.y + f.d / 2));
      live.rotation.y = THREE.MathUtils.degToRad(f.rot);
      live.visible = !f.removed;
    }
    for (const item of [...selection]) if (item.removed) selection.delete(item);
    if (!selection.has(edit.selected)) edit.selected = selection.size ? [...selection].at(-1) : null;
    resetHighlight();
    if (edit.selected) setSelectionTint(true);
    updateSelection();
    publishFixtures();
    requestDraw();
  }
  controls.actions.undo = () => {
    if (!history.length) return false;
    future.push(fixtureSnapshot());
    restoreSnapshot(history.pop());
    syncHistoryState();
    return true;
  };
  controls.actions.redo = () => {
    if (!future.length) return false;
    history.push(fixtureSnapshot());
    restoreSnapshot(future.pop());
    syncHistoryState();
    return true;
  };

  // 拾取、选择、高亮与悬停抽到 editor/selection.ts；选择集与悬停状态归模块所有。
  const selectionApi = createSelection({
    THREE, camera, surface, fixtureGroups, meshToFixture, materialOwners, markerByFixture,
    selectionHelper, selectionBox, markerFill, markerLine,
    summarize, selectionGap, requestDraw, controls, edit,
  });
  const {
    selection, setSelectionTint, updateSelection, selectFixture, resetHighlight,
    setHover, getHovered, subscribeFixture, pickFixture, groundPoint,
  } = selectionApi;

  let lastBlocker = null;
  // 整组移动用：合法性已由二分判定，直接落位，保证每个成员位移完全一致。
  function placeFixtureRaw(f, cx, cy) {
    const group = fixtureGroups.get(f);
    if (!group) return;
    group.position.copy(toWorld(cx, cy));
    f.x = cx - f.w / 2;
    f.y = cy - f.d / 2;
  }

  function setFixtureCenter(f, cx, cy) {
    const group = fixtureGroups.get(f);
    if (!group) return false;
    const point = clampCenter(f, cx, cy);
    group.position.copy(toWorld(point.x, point.y));
    f.x = point.x - f.w / 2;
    f.y = point.y - f.d / 2;
    const inside = fixtureReachable(point.x, point.y, f);
    lastBlocker = findBlocker(f, point.x, point.y);
    const ok = inside && !lastBlocker;
    setSelectionTint(ok);
    updateSelection();
    return ok;
  }

  controls.actions.selectFixture = id => {
    selectFixture(storeData.fixtures.find(item => item.id === id) ?? null);
  };
  controls.actions.toggleFixture = id => {
    selectFixture(storeData.fixtures.find(item => item.id === id) ?? null, true);
  };
  controls.actions.rotateFixture = (id, direction = 1) => {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const before = fixtureSnapshot();
    const previousRot = Number(f.rot) || 0;
    f.rot = (previousRot + (direction >= 0 ? 90 : 270)) % 360;
    group.rotation.y = THREE.MathUtils.degToRad(f.rot);
    // 转完可能压到墙外，夹回店内；压到邻居就退回原朝向。
    const ok = setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2);
    if (!ok && lastBlocker) {
      const blockerName = lastBlocker.name;
      f.rot = previousRot;
      group.rotation.y = THREE.MathUtils.degToRad(previousRot);
      setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2);
      controls.update({message: `旋转会和「${blockerName}」重叠，已保持原朝向。`});
      requestDraw();
      return false;
    }
    pushHistory(before);
    controls.update({selectedFixture: summarize(f), message: ''});
    publishFixtures();
    requestDraw();
    return true;
  };
  controls.actions.deleteSelection = () => {
    const members = [...selection].filter(f => fixtureGroups.has(f) && !f.removed);
    if (!members.length) return false;
    pushHistory();
    for (const f of members) {
      f.removed = true;
      releaseIfReplayable(f);
    }
    selection.clear();
    edit.selected = null;
    resetHighlight();
    controls.update({selectedFixture: null, selectedCount: 0, selectedIds: []});
    updateSelection();
    publishFixtures();
    controls.update({message: `已移出 ${members.length} 件。`});
    requestDraw();
    return true;
  };
  controls.actions.deleteFixture = id => {
    const f = storeData.fixtures.find(item => item.id === id);
    if (!f) return;
    pushHistory();
    f.removed = true;
    releaseIfReplayable(f);
    if (edit.selected === f) selectFixture(null);
    publishFixtures();
    requestDraw();
  };
  let editSequence = 0;
  function nextFixtureId() {
    const used = new Set(storeData.fixtures.map(f => f.id));
    let id;
    do { id = 'editor-' + (++editSequence); } while (used.has(id));
    return id;
  }
  // 落点被占用时，沿同心圆找一个能放下的空位。
  function findFreeSpot(f, cx, cy) {
    const near = mmToUnitsX(100);
    const far = mmToUnitsX(900);
    for (let radius = near; radius <= far; radius += near) {
      for (let step = 0; step < 12; step++) {
        const angle = step / 12 * Math.PI * 2;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius * (storeData.scale.x / storeData.scale.y);
        if (!fixtureReachable(x, y, f)) continue;
        if (findBlocker(f, x, y)) continue;
        return {x, y};
      }
    }
    return null;
  }

  controls.actions.addFixture = (componentId, dropPoint) => {
    const component = componentById.get(componentId);
    if (!component || previewComponent) return false;
    const before = fixtureSnapshot();
    const point = dropPoint ? {x: toPlanX(dropPoint.x), y: toPlanY(dropPoint.z)} : {...plan.ORIGIN};
    const f = resolveFixture({id: nextFixtureId(), componentId, info: '编辑模式新增'}, storeData.scale);
    Object.defineProperty(f, 'rawKeys', {
      value: new Set(['id', 'componentId', 'name', 'info']), enumerable: false, configurable: true,
    });
    let cx = Math.round(point.x / SNAP_X) * SNAP_X;
    let cy = Math.round(point.y / SNAP_Y) * SNAP_Y;
    if (!fixtureReachable(cx, cy, f)) {
      cx = plan.ORIGIN.x;
      cy = plan.ORIGIN.y;
    }
    let message = '';
    if (findBlocker(f, cx, cy)) {
      const spot = findFreeSpot(f, cx, cy);
      if (spot) {
        cx = spot.x;
        cy = spot.y;
        message = '落点已被占用，已放到最近的空位。';
      } else {
        message = '附近没有空位，拖开后再调整。';
      }
    }
    f.x = cx - f.w / 2;
    f.y = cy - f.d / 2;
    storeData.fixtures.push(f);
    drawCatalogFixtures([f]);
    const group = wrapFixture(f);
    if (!group) {
      storeData.fixtures.pop();
      return false;
    }
    for (const {mesh: item} of catalogMeshes.get(f) ?? []) {
      const opaque = !item.material.transparent && !item.material.transmission;
      item.castShadow = opaque;
      item.receiveShadow = opaque && item.material.isMeshStandardMaterial;
    }
    applyFinishPalette();
    pushHistory(before);
    selectFixture(f);
    publishFixtures();
    controls.update({message});
    requestDraw();
    return true;
  };
  controls.actions.dropComponent = (componentId, clientX, clientY) => {
    const point = groundPoint(clientX, clientY);
    return controls.actions.addFixture(componentId, point);
  };

  controls.actions.subscribeFixture = (id, hooks) => {
    const fixture = storeData.fixtures.find(item => item.id === id);
    if (!fixture) return () => {};
    return subscribeFixture(fixture, hooks);
  };
  controls.actions.hoverFixture = id => {
    setHover(id ? storeData.fixtures.find(item => item.id === id) ?? null : null);
  };

  // 复制一份，放在源构件旁边最近的空位。
  controls.actions.duplicateFixture = id => {
    const source = storeData.fixtures.find(item => item.id === id);
    if (!source?.componentId || previewComponent) return false;
    const before = fixtureSnapshot();
    const copy = resolveFixture({id: nextFixtureId(), componentId: source.componentId,
      info: source.info ?? '编辑模式复制'}, storeData.scale);
    Object.defineProperty(copy, 'rawKeys', {
      value: new Set(['id', 'componentId', 'name', 'info']), enumerable: false, configurable: true,
    });
    copy.rot = Number(source.rot) || 0;
    const cx = source.x + source.w / 2 + source.w / 2 + mmToUnitsX(120);
    const cy = source.y + source.d / 2;
    const spot = isFreeCenter(copy, cx, cy) ? {x: cx, y: cy} : findFreeSpot(copy, cx, cy);
    if (!spot) {
      controls.update({message: '附近没有空位放复制件。'});
      return false;
    }
    copy.x = spot.x - copy.w / 2;
    copy.y = spot.y - copy.d / 2;
    storeData.fixtures.push(copy);
    drawCatalogFixtures([copy]);
    const group = wrapFixture(copy);
    if (!group) {
      storeData.fixtures.pop();
      return false;
    }
    for (const {mesh: item} of catalogMeshes.get(copy) ?? []) {
      const opaque = !item.material.transparent && !item.material.transmission;
      item.castShadow = opaque;
      item.receiveShadow = opaque && item.material.isMeshStandardMaterial;
    }
    applyFinishPalette();
    pushHistory(before);
    selectFixture(copy);
    publishFixtures();
    controls.update({message: '已复制一份。'});
    requestDraw();
    return true;
  };

  // 镜头对准选中构件。
  controls.actions.focusFixture = id => {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    panOffset.set(group.position.x, 0, group.position.z);
    focusY = .9;
    const size = Math.max(f.w / storeData.scale.x, f.d / storeData.scale.y);
    span = THREE.MathUtils.clamp(size * 5.5, 2.6, 9);
    requestDraw();
    saveSettings();
    return true;
  };

  // 等距分布：保留两端，把中间构件按相等的净距排开。
  // 整组位移：二分出"全组都合法"的最大比例后应用。
  function moveGroupBy(members: Fixture[], dx: number, dy: number) {
    const group = new Set<Fixture>(members);
    const origins = new Map<Fixture, {x: number; y: number}>(
      members.map(f => [f, {x: f.x + f.w / 2, y: f.y + f.d / 2}]));
    const fits = t => members.every(f => {
      const o = origins.get(f);
      return isFreeCenter(f, o.x + dx * t, o.y + dy * t, group);
    });
    let low = 0;
    let high = 1;
    if (fits(1)) low = 1;
    else {
      for (let i = 0; i < 14; i++) {
        const mid = (low + high) / 2;
        if (fits(mid)) low = mid;
        else high = mid;
      }
    }
    if (low <= 0) return 0;
    for (const f of members) {
      const o = origins.get(f);
      placeFixtureRaw(f, o.x + dx * low, o.y + dy * low);
    }
    return low;
  }

  // 对齐、分布与数值定位：动作实现抽到 editor/alignActions.ts，落位仍由场景裁决。
  const alignActions = createAlignActions({
    THREE, controls, storeData, fixtureGroups, selection, edit, summarize, fixtureSnapshot,
    pushHistory, publishFixtures, requestDraw, setFixtureCenter, setSelectionTint, updateSelection,
    placeFixtureRaw, isFreeCenter, planBox, rotatedHalf, toWorld, getLastBlocker: () => lastBlocker, moveGroupBy, WALL: layoutMath.WALL,
  });
  controls.actions.distributeSelection = alignActions.distributeSelection;
  controls.actions.alignFixtureTo = alignActions.alignFixtureTo;
  controls.actions.alignSelection = alignActions.alignSelection;
  controls.actions.setFixtureAngle = alignActions.setFixtureAngle;
  controls.actions.setFixtureWalls = alignActions.setFixtureWalls;
  controls.actions.setFixtureRotation = alignActions.setFixtureRotation;

  // 仅开发环境：把构件世界中心投影成屏幕坐标，便于自动化回归拖动。
  if (import.meta.env?.DEV) {
    controls.actions.debugProject = id => {
      const f = storeData.fixtures.find(item => item.id === id);
      const group = f && fixtureGroups.get(f);
      if (!group) return null;
      const point = group.position.clone().project(camera);
      const rect = surface.getBoundingClientRect();
      return {
        x: rect.left + (point.x + 1) / 2 * rect.width,
        y: rect.top + (1 - point.y) / 2 * rect.height,
        visible: Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1,
      };
    };
    controls.actions.debugTryMove = (id, cx, cy) => {
      const f = storeData.fixtures.find(item => item.id === id);
      if (!f) return {error: 'no fixture'};
      const ok = setFixtureCenter(f, cx, cy);
      return {ok, blocker: lastBlocker?.id ?? null, x: f.x, y: f.y,
        center: {x: f.x + f.w / 2, y: f.y + f.d / 2}};
    };
    controls.actions.debugOverlaps = () => {
      const pairs = [];
      const active = storeData.fixtures.filter(f => !f.removed && fixtureGroups.has(f));
      for (let i = 0; i < active.length; i++) {
        for (let j = i + 1; j < active.length; j++) {
          const a = active[i];
          const b = active[j];
          if (a.collision === false || b.collision === false) continue;
          const ra = verticalRange(a);
          const rb = verticalRange(b);
          if (Math.min(ra.max, rb.max) - Math.max(ra.min, rb.min) <= VERTICAL_TOLERANCE) continue;
          const boxA = planBox(a, a.x + a.w / 2, a.y + a.d / 2);
          const boxB = planBox(b, b.x + b.w / 2, b.y + b.d / 2);
          const overlapX = Math.min(boxA.maxX, boxB.maxX) - Math.max(boxA.minX, boxB.minX);
          const overlapZ = Math.min(boxA.maxY, boxB.maxY) - Math.max(boxA.minY, boxB.minY);
          if (overlapX > OVERLAP_TOLERANCE && overlapZ > OVERLAP_TOLERANCE) pairs.push([a.id, b.id]);
        }
      }
      return pairs;
    };
    controls.actions.debugPick = (x, y) => pickFixture(x, y)?.id ?? null;
    controls.actions.debugWalls = () => ({wall: {...layoutMath.WALL}, origin: {...layoutMath.ORIGIN}});
    controls.actions.debugBox = id => {
      const f = storeData.fixtures.find(item => item.id === id);
      if (!f) return null;
      const half = rotatedHalf(f);
      return {halfX: +half.x.toFixed(2), halfY: +half.y.toFixed(2), rot: Number(f.rot) || 0,
        widthMeters: +(half.x * 2 / storeData.scale.x).toFixed(3)};
    };
    // 纯数学探针：不改变状态，只按给定角度算包围盒，用于验证旋转数学。
    controls.actions.debugHalf = (id, rot) => {
      const f = storeData.fixtures.find(item => item.id === id);
      if (!f) return null;
      const half = rotatedHalf({...f, rot});
      return {halfX: +half.x.toFixed(2), halfY: +half.y.toFixed(2)};
    };
    controls.actions.debugLanding = () => ({
      visible: landingStrips.some(strip => strip.visible),
      // 四条边条取中线才是落点中心
      x: +((landingStrips[0].position.x + landingStrips[1].position.x) / 2).toFixed(3),
      z: +((landingStrips[2].position.z + landingStrips[3].position.z) / 2).toFixed(3),
      color: '#' + landingMaterial.color.getHexString(),
    });
    controls.actions.debugGrid = () => {
      if (!floorGrid) return {visible: false, opacity: 0, exists: false};
      floorGrid.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(floorGrid);
      const uv = floorGrid.geometry.attributes.uv;
      return {
        exists: true,
        visible: floorGrid.visible,
        opacity: +floorGrid.material.opacity.toFixed(2),
        y: +floorGrid.position.y.toFixed(3),
        box: [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map(v => +v.toFixed(2)),
        uv: uv ? [uv.getX(0), uv.getY(0), uv.getX(1), uv.getY(1)].map(v => +v.toFixed(2)) : null,
        map: Boolean(floorGrid.material.map),
      };
    };
    controls.actions.debugCamera = () => ({angle, elevation, span, pan: panOffset.toArray()});
    controls.actions.debugGuides = () => ({
      vertical: guideVertical.visible,
      horizontal: guideHorizontal.visible,
      verticalX: +guideVertical.position.x.toFixed(3),
      horizontalZ: +guideHorizontal.position.z.toFixed(3),
    });
    controls.actions.debugFlags = () => {
      let sprites = 0;
      let inLabels = 0;
      scene.traverseVisible(item => {
        if (!item.isSprite) return;
        sprites++;
        for (let node = item; node; node = node.parent) if (node === labels) { inLabels++; break; }
      });
      return {
        editing: edit.active,
        labels: labels.visible,
        labelsChildren: labels.children.length,
        spritesVisible: sprites,
        spritesUnderLabels: inLabels,
        selection: selectionHelper.visible,
        selected: edit.selected?.id ?? null,
        guides: guideVertical.visible || guideHorizontal.visible,
        hovered: getHovered()?.id ?? null,
        fixtures: fixtureGroups.size,
      };
    };
  }

  controls.actions.saveLayout = async () => {
    await fixtureStore.save(controls.getSnapshot().storeName);
    publishFixtures(false);
  };
  controls.actions.setEditing = active => {
    const next = Boolean(active);
    if (next === edit.active) return;
    edit.active = next;
    if (next) {
      edit.labelsVisible = labels.visible;
      labels.visible = false;
      setGridMode('idle');
      controls.update({toggles: {...controls.getSnapshot().toggles, labels: false}});
    } else {
      setGridMode('off');
      labels.visible = edit.labelsVisible;
      controls.update({toggles: {...controls.getSnapshot().toggles, labels: edit.labelsVisible}});
      selectionHelper.visible = false;
      edit.selected = null;
    }
    controls.update({editing: next, selectedFixture: null});
    requestDraw();
  };
  if (controls.getSnapshot().editing) {
    edit.active = true;
    edit.labelsVisible = labels.visible;
    labels.visible = false;
    setGridMode('idle');
    controls.update({toggles: {...controls.getSnapshot().toggles, labels: false}});
    publishFixtures(false);
  }

  // 指针、拖动、键盘与缩放抽到 editor/pointerController.ts；相机标量经 view 访问器共享。
  const view = {
    get angle() { return angle; }, set angle(value) { angle = value; },
    get elevation() { return elevation; }, set elevation(value) { elevation = value; },
    get span() { return span; }, set span(value) { span = value; },
    get focusY() { return focusY; }, set focusY(value) { focusY = value; },
  };
  const pointerApi = createPointerController({
    THREE, surface, camera, host, tip, view, panOffset,
    edit, controls, storeData, previewComponent, storePreview,
    requestDraw, saveSettings, pickFixture, setHover, setSelectionTint, updateSelection,
    selectFixture, publishFixtures, pushHistory, fixtureSnapshot, moveGroupBy,
    summarize, selection, setGridMode, updateLanding, hideLanding,
    updateGroupBox, hideGroupBox, drawGuides, predictLanding, buildMeasureLabels,
    groundPoint, toPlanX, toPlanY, isFreeCenter, placeFixtureRaw, alignToGuides, setFixtureCenter,
    getLastBlocker: () => lastBlocker, SNAP_X, SNAP_Y, NUDGE_X, NUDGE_Y, NUDGE_FINE_X, NUDGE_FINE_Y,
    mmToUnitsX, mmToUnitsY, picking,
  });
  controls.actions.zoom = factor => pointerApi.zoomBy(factor);

  const baseRoles = new Map(Object.entries(finishRoles).filter(([, color]) => color)
    .map(([role, color]) => [color, role]));
  const finishMaterials = new Map();
  // 组件化结构在挂载后才建材质，需要再登记一次，配色预设才会作用到它们。
  function collectFinishMaterials(root: any) {
    root.traverse((item: any) => {
      const material = item.material;
      if (!item.isMesh || !material?.isMeshStandardMaterial) return;
      const color = '#' + material.color.getHexString();
      const role = cabinetFinishRoles.get(material) ?? material.userData.finishRole ?? baseRoles.get(color);
      if (role) finishMaterials.set(material, {
        role, color, baseRole: baseRoles.get(color),
        fields: Object.fromEntries(finishFields.filter(field => field in material)
          .map(field => [field, material[field]])),
      });
    });
  }
  collectFinishMaterials(scene);
  const presets = new Map(finishPresets.map(preset => [preset.style.id, preset]));
  function applyFinishPalette() {
    const materials = presets.get(controls.getSnapshot().palette)?.materials ?? {};
    const palette = Object.fromEntries(Object.entries(materials).filter(([role]) => finishRoles[role])
      .map(([role, config]) => [finishRoles[role], (config as Record<string, unknown>).baseColor]));
    const roleColors = Object.fromEntries(Object.entries(materials).map(([role, config]) => [role, (config as Record<string, unknown>).baseColor]));
    for (const [material, original] of finishMaterials) {
      const config = {...materials[original.baseRole], ...materials[original.role]};
      material.color.set(config.baseColor ?? original.color);
      for (const [field, value] of Object.entries(original.fields)) {
        const next = config[field] ?? value;
        if (field === 'transmission' && Boolean(material[field]) !== Boolean(next)) material.needsUpdate = true;
        material[field] = next;
      }
    }
    applyCatalogStyles(palette, roleColors);
  }
  controls.actions.palette = (palette, persist = true) => {
    controls.update({palette});
    applyFinishPalette();
    draw();
    if (persist) saveSettings();
  };
  controls.actions.previewPreset = preset => {
    presets.set(':preview', preset);
    controls.update({preview: preset});
    controls.actions.palette(':preview', false);
  };
  controls.actions.commitPreset = preset => {
    presets.delete(':preview');
    presets.set(preset.style.id, preset);
    controls.update({presets: [...presets.values()], preview: null});
    controls.actions.palette(preset.style.id);
  };
  const initialPalette = previewComponent ? 'chestnut-light'
    : presets.has(savedSettings?.palette) ? savedSettings.palette : 'warm-gray';
  controls.update({presets: [...presets.values()], palette: presets.has(initialPalette) ? initialPalette : presets.keys().next().value});
  applyFinishPalette();
  const resizeObserver = new ResizeObserver(requestDraw);
  resizeObserver.observe(host);
  // 组件化柜体在挂载后才进入 catalogMeshes，所以这一步要在挂载后能再跑一次。
  function applyShadowFlags() {
    if (previewComponent) return;
    for (const entries of catalogMeshes.values()) {
      for (const {mesh} of entries) {
        const opaque = !mesh.material.transparent && !mesh.material.transmission;
        mesh.castShadow = opaque;
        mesh.receiveShadow = opaque && mesh.material.isMeshStandardMaterial;
      }
    }
  }
  applyShadowFlags();
  sceneReady = true;
  let unmountCanvas;
  let disposed = false;
  mountModelCanvas({
    renderer, scene, camera, host, dpr: fullPixelRatio,
    renderFrame: renderModelFrame,
    children: [
      createElement(StructureView, {key: 'island', build: buildIsland, layer: islandLayer, name: 'island'}),
      createElement(StructureView, {key: 'storage', build: buildStorage, layer: storageLayer, name: 'storage'}),
      ...componentFixtures.map(f =>
        createElement(FixtureView, {
          key: f.id, data: f, build: buildFixtureGroup, layer: fixtureLayer,
          subscribe: controls.actions.subscribeFixture,
        })),
    ],
    redraw(advance) {
      if (disposed) return;
      advanceModelFrame = advance;
      // 组件化构件在 R3F 首次渲染后才挂进场景：配色、阴影与发布都要在这里补一次，
      // 否则它们拿不到配色预设（组件库预览也会因此偏色）。
      applyFinishPalette();
      if (!previewComponent) {
        applyShadowFlags();
        publishFixtures(false);
      }
      controls.update({ready: true});
      if (previewComponent) {
        showCatalogPreview(previewComponent);
      } else {
        setView(Object.hasOwn(views,savedSettings?.view) ? savedSettings.view : 'overview');
        const savedCamera = savedSettings?.camera;
        if (Array.isArray(savedCamera) && savedCamera.length===6 && savedCamera.every(Number.isFinite) && savedCamera[2]>0) {
          [angle,elevation,span]=savedCamera;
          panOffset.fromArray(savedCamera,3);
          draw();
        }
      }
    },
  }).then(unmount => {
    if (disposed) unmount();
    else unmountCanvas = unmount;
  }).catch(error => {
    console.error(error);
    const notice = document.createElement('p');
    notice.className = 'error';
    notice.setAttribute('role', 'alert');
    notice.textContent = '无法启动三维模型。';
    host.append(notice);
  });

  window.addEventListener('pagehide', function release(event) {
    if (event.persisted) return;
    window.removeEventListener('pagehide', release);
    disposed = true;
    resizeObserver.disconnect();
    cancelAnimationFrame(pendingFrame);
    pointerApi.cancelWheelTimer();
    advanceModelFrame = undefined;
    unmountCanvas?.();
    enhancedRenderer?.dispose();
    environment?.dispose();
    renderer.dispose();
  });
}
