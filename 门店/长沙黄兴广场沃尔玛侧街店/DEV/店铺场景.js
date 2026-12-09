import {finishRoles, finishFields} from '../../../数据/配色方案.js';
import {saveFixturesDraft} from '../../../数据/读取数据.js';
import {createFixtureResolver} from '../../../组件库/解析组件.js';
import {createCatalogDrawer} from '../../../组件库/绘制柜体.js';
import {createMachineDrawer} from '../../../组件库/绘制设备.js';
import {createWallDrawer} from '../../../组件库/绘制长沙墙面.js';
import {createCatalogAppearance} from '../../../组件库/模型样式.js';
import {createLayoutGeometry} from './布局计算.js';
import {mountModelCanvas} from '../../../src/components/ModelCanvas.jsx';

export function renderStoreModel({controls, THREE, renderer, backend, loadEnhancedRendering, storeData, componentCatalog, finishPresets, modelPreferences}) {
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
  const host = document.querySelector('#viewport');
  const previewParams = new URLSearchParams(location.search);
  const previewComponent = previewParams.get('component-preview');
  const storePreview = previewParams.has('store-preview');
  if (previewComponent || storePreview) document.documentElement.classList.add('component-preview');
  const tip = document.querySelector('#tip');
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
  const target = new THREE.Vector3(0, .55, 0);
  const picking = [];
  const labels = new THREE.Group();
  const outlets = new THREE.Group();
  const cameras = new THREE.Group();
  const upper = new THREE.Group();
  const upperLabels = new THREE.Group();
  labels.add(upperLabels);
  scene.add(labels, outlets, cameras, upper);

  const X = x => (x - 574) / storeData.scale.x;
  const Z = y => (y - 749) / storeData.scale.y;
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
  function block(x,y,w,d,base,height,shade,parent=scene,info='',opacity=1) {
    const item = mesh(new THREE.BoxGeometry(X(w+574),height,d/storeData.scale.y),color(shade,opacity),parent,info);
    item.position.set(X(x+w/2),base+height/2,Z(y+d/2));
    return item;
  }
  function slab(points, holes, base, height, shade, info='') {
    function trace(path, vertices) {
      vertices.forEach(([x,y],index) => path[index ? 'lineTo' : 'moveTo'](X(x),-Z(y)));
      path.closePath();
      return path;
    }
    const shape = trace(new THREE.Shape(),points);
    shape.holes = holes.map(vertices => trace(new THREE.Path(),vertices));
    const item = mesh(new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}),color(shade),scene,info);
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
  slab(storeData.footprint,[], -.13,.13,'#e8e2d3').receiveShadow = true;
  const storage = fixture('storage');
  const {x:storageX,y:storageY,w:storageWidth,d:storageDepth} = storage;
  const partitionX = storageX+storageWidth;
  const storageFront = storageY+storageDepth;
  const partitionThickness = storeData.partitionThickness;
  const {x:entryX,y:entryY,w:entryWidth,d:entryDepth} = storeData.storefront;
  block(storageX,storageY,storageWidth,storageDepth,0,.012,'#ddd0b7');
  block(entryX,entryY,entryWidth,entryDepth,-.09,.08,'#c4c7b8');
  const [rearLeft,rearRight,frontRight,frontLeft,step,streetLeft] = storeData.footprint;
  const interiorWidth = rearRight[0]-rearLeft[0];
  const rightWallDepth = frontRight[1]-rearRight[1];
  const leftWallDepth = streetLeft[1]-rearLeft[1];
  const walls = [
    [rearLeft[0]-10,rearLeft[1],10,leftWallDepth],
    [rearRight[0],rearRight[1],10,rightWallDepth],
    [rearLeft[0],rearLeft[1]-10,interiorWidth,10],
    [streetLeft[0],streetLeft[1],step[0]-streetLeft[0],9],
  ];
  for (const wall of walls) block(...wall,0,.32,'#efe5d5');
  const storageWallHeight = 2.40;
  const storageWallColor = '#e5d5bb';
  const storageInfo = '小仓库 · 2.00 × 1.50 m。剖切图墙高暂按 2.40 m 示意。';
  for (const wall of [[storageX-10,storageY,10,storageDepth],[storageX,storageY-10,storageWidth+partitionThickness,10]]) {
    block(...wall,.32,storageWallHeight-.32,storageWallColor,scene,storageInfo);
  }
  block(partitionX,storageY,partitionThickness,storageDepth,0,storageWallHeight,storageWallColor,scene,storageInfo);
  const curtainInfo = '小仓库 · 朝收银台一侧为整幅灰松绿布帘。';
  const curtainHeight = 2.28;
  const curtainWidth = storageWidth/storeData.scale.x;
  const curtain = new THREE.PlaneGeometry(curtainWidth,curtainHeight,96,1);
  const curtainVertices = curtain.attributes.position;
  for (let i=0; i<curtainVertices.count; i++) {
    curtainVertices.setZ(i,.023*Math.sin(curtainVertices.getX(i)*Math.PI*24/curtainWidth));
  }
  curtain.computeVertexNormals();
  const curtainMaterial = color('#536b5d');
  curtainMaterial.side = THREE.DoubleSide;
  const curtainPanel = mesh(curtain,curtainMaterial,scene,curtainInfo);
  curtainPanel.position.set(X(storageX+storageWidth/2),.035+curtainHeight/2,Z(storageFront));
  block(storageX,storageFront-3,storageWidth,6,2.315,.025,'#594a3c',scene,curtainInfo);
  const entryWallInfo = '门头两侧米白墙垛，墙垛宽度暂按模型示意。';
  block(166,2144,30,54,0,3.15,'#efe5d5',scene,entryWallInfo);
  block(1058,2144,30,54,0,3.15,'#efe5d5',scene,entryWallInfo);
  const signWidth = 3.80;
  const signHeight = 1.50;
  const signBottom = 3.15;
  const signCenter = 627;
  const signPlanWidth = signWidth*968/3.8;
  const signInfo = '临街招牌 · 门头上方居中，招牌横长 3.80 m、竖高 1.50 m，「长沙特产」单字字形高 1.00 m，四字字宽合计 2.50 m，相邻字距 0.12 m。安装标高为示意。';
  block(signCenter-signPlanWidth/2,2177,signPlanWidth,21,signBottom,signHeight,'#193b30',scene,signInfo);
  const signCanvas = document.createElement('canvas');
  const signPixelsPerMeter = 512;
  signCanvas.width = Math.round(signWidth*signPixelsPerMeter);
  signCanvas.height = Math.round(signHeight*signPixelsPerMeter);
  const signArt = signCanvas.getContext('2d');
  signArt.fillStyle = '#193b30';
  signArt.fillRect(0,0,signCanvas.width,signCanvas.height);
  signArt.strokeStyle = '#ad946c';
  signArt.lineWidth = 3;
  const borderInset = 25;
  signArt.strokeRect(borderInset,borderInset,signCanvas.width-2*borderInset,signCanvas.height-2*borderInset);
  signArt.textBaseline = 'middle';
  signArt.textAlign = 'left';
  signArt.fillStyle = '#efe5d5';
  signArt.font = '700 308px "Songti SC", "Noto Serif CJK SC", "SimSun", serif';
  const titleCharacters = Array.from('长沙特产', character => {
    const metrics = signArt.measureText(character);
    return {character,left:metrics.actualBoundingBoxLeft,
      width:metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
      ascent:metrics.actualBoundingBoxAscent,descent:metrics.actualBoundingBoxDescent};
  });
  const titleGlyphWidth = 2.50*signPixelsPerMeter;
  const titleGap = .12*signPixelsPerMeter;
  const titleInkWidth = titleCharacters.reduce((total,{width})=>total+width,0);
  const titleScale = titleGlyphWidth/titleInkWidth;
  const titleWidth = titleGlyphWidth+titleGap*(titleCharacters.length-1);
  const titleStart = (signCanvas.width-titleWidth)/2;
  let titleX = titleStart;
  for (const {character,left,width,ascent,descent} of titleCharacters) {
    const heightScale = signPixelsPerMeter/(ascent+descent);
    signArt.save();
    signArt.translate(titleX,signCanvas.height/2+.07*signPixelsPerMeter+(ascent-descent)*heightScale/2);
    signArt.scale(titleScale,heightScale);
    signArt.fillText(character,left,0);
    signArt.restore();
    titleX += width*titleScale+titleGap;
  }
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const signFace = mesh(new THREE.PlaneGeometry(signWidth,signHeight),
    new THREE.MeshBasicMaterial({map:signTexture}),scene,signInfo);
  signFace.position.set(X(signCenter),signBottom+signHeight/2,Z(2198)+.003);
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
    const logoHeight = .34*signPixelsPerMeter;
    const logoWidth = logoHeight*cropWidth/cropHeight;
    signArt.drawImage(logoCanvas,left,top,cropWidth,cropHeight,
      titleStart-logoWidth+.04*signPixelsPerMeter,.23*signPixelsPerMeter,logoWidth,logoHeight);
    for (const updateLogo of wallDisplayLogos) updateLogo(brandLogo,left,top,cropWidth,cropHeight);
    drawCoolerLogo?.(logoCanvas,left,top,cropWidth,cropHeight);
    signTexture.needsUpdate = true;
    draw();
  };
  brandLogo.src = 'data:image/png;base64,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';
  badge('01 卷帘门',627,2196,2.30);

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

  function displayShelves(x,y,w,d,left,parent,detail,{slanted=false,columns=1,openBottom=0,grid}={}) {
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
      x: 574,
      y: 749
    }, storeData.scale)
    : null;
  const drawCatalogMachine = createMachineDrawer({THREE, X, Z, scene, storeData, mesh, color, wood, worktopWood, doorGreen});
  const drawCatalogFixtures = createCatalogDrawer({
    THREE, X, Z, scene, storeData, mesh, color, wood, worktopWood, shelfWood, doorGreen, islandDoorGreen,
    withCatalogFixture, drawChangshaWall, drawCatalogMachine, badge, displayShelves, upper, upperLabels, openDisplay,
    lowerHeight, lowerDoors, block, cabinetFinishRoles, signArt, previewComponent,
    setCoolerLogo(callback) { drawCoolerLogo = callback; },
  });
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

  function drawFixturesIndividually(fixtures) {
    for (const f of fixtures) {
      // 岛台由门店专属结构绘制，不进入可拖动集合。
      if (f.kind === 'tiered-island') continue;
      drawCatalogFixtures([f]);
      wrapFixture(f);
    }
  }
  drawFixturesIndividually(previewComponent ? (catalogPreviewFixture ? [catalogPreviewFixture] : []) : storeData.fixtures);
  badge('小仓库',281.053,-282,2.54);
  const {roomHeight} = storeData;
  const ceiling = new THREE.Group();
  scene.add(ceiling);
  const ceilingInfo = '米白色天花板 · 完成面离地 3.30 m，轨道与商品吊牌由此悬挂。';
  block(...rearLeft,interiorWidth,leftWallDepth,roomHeight,.065,'#f3eee3',ceiling,ceilingInfo);
  block(...step,frontRight[0]-step[0],frontLeft[1]-step[1],roomHeight,.065,'#f3eee3',ceiling,ceilingInfo);

  const leftWall = new THREE.Group();
  const rightWall = new THREE.Group();
  scene.add(leftWall, rightWall);
  const plasterCanvas = document.createElement('canvas');
  plasterCanvas.width = plasterCanvas.height = 512;
  const plaster = plasterCanvas.getContext('2d');
  plaster.fillStyle = '#f0e7d6';
  plaster.fillRect(0,0,512,512);
  let plasterSeed = 169;
  function plasterRandom() {
    plasterSeed = (Math.imul(plasterSeed,1664525)+1013904223) >>> 0;
    return plasterSeed/4294967296;
  }
  for (let fiber=0; fiber<2100; fiber++) {
    const x = plasterRandom()*512;
    const y = plasterRandom()*512;
    const length = 2+plasterRandom()*11;
    const direction = plasterRandom()*Math.PI*2;
    plaster.strokeStyle = fiber%4===0 ? '#a7834c70' : '#c6a67360';
    plaster.lineWidth = .5+plasterRandom()*.65;
    plaster.beginPath();
    plaster.moveTo(x,y);
    plaster.lineTo(x+Math.cos(direction)*length,y+Math.sin(direction)*length);
    plaster.stroke();
  }
  const plasterMap = new THREE.CanvasTexture(plasterCanvas);
  plasterMap.colorSpace = THREE.SRGBColorSpace;
  plasterMap.wrapS = plasterMap.wrapT = THREE.RepeatWrapping;
  plasterMap.anisotropy = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() ?? 4);
  const plasterMaterial = new THREE.MeshStandardMaterial({map:plasterMap,roughness:.96});
  plasterMaterial.userData.finishRole = 'plasterWall';
  const tofuInfo = '袋装臭豆腐挂陈 · 12 号柜靠店尾一侧，顶边离地 2.15 m，与柜顶齐平。';
  const pouchCanvas = document.createElement('canvas');
  pouchCanvas.width = 128;
  pouchCanvas.height = 176;
  const pack = pouchCanvas.getContext('2d');
  pack.fillStyle = '#292724';
  pack.fillRect(0,0,128,176);
  pack.fillStyle = '#993831';
  pack.fillRect(0,10,128,30);
  pack.fillStyle = '#f0dfb3';
  pack.textAlign = 'center';
  pack.font = 'bold 16px "PingFang SC",sans-serif';
  pack.fillText('长沙特产',64,31);
  pack.font = 'bold 27px "PingFang SC",sans-serif';
  pack.fillText('臭豆腐',64,80);
  for (const [x,y] of [[23,98],[59,103],[78,126],[38,130]]) {
    pack.fillStyle = '#624c37';
    pack.fillRect(x,y,25,21);
    pack.fillStyle = '#403327';
    pack.fillRect(x+3,y+3,20,15);
  }
  pack.fillStyle = '#b5965e';
  pack.fillRect(10,163,108,2);
  const pouchMap = new THREE.CanvasTexture(pouchCanvas);
  pouchMap.colorSpace = THREE.SRGBColorSpace;
  const pouchFace = new THREE.MeshStandardMaterial({map:pouchMap,roughness:.86});
  const pouchBody = color('#302c25');
  const hookMetal = color('#514637');
  const cabinetTop = lowerHeight+upperHeight;
  const shelfGeometry = new THREE.BoxGeometry(X(6+574),.009,501/storeData.scale.y);
  const bodyGeometry = new THREE.BoxGeometry(.026,.176,.143);
  const faceGeometry = new THREE.PlaneGeometry(.143,.176);
  const hookGeometry = new THREE.BoxGeometry(.046,.009,.009);
  const shelfInstances = new THREE.InstancedMesh(shelfGeometry,color('#514637'),8);
  const bagBodies = new THREE.InstancedMesh(bodyGeometry,pouchBody,80);
  const bagFaces = new THREE.InstancedMesh(faceGeometry,pouchFace,80);
  const bagHooks = new THREE.InstancedMesh(hookGeometry,hookMetal,80);
  const instanceTransform = new THREE.Object3D();
  for (const item of [shelfInstances,bagBodies,bagFaces,bagHooks]) {
    item.userData.info = tofuInfo;
    rightWall.add(item);
    picking.push(item);
  }
  let shelfIndex = 0;
  let bagIndex = 0;
  for (let row=0; row<8; row++) {
    const top = cabinetTop-row*.235;
    instanceTransform.position.set(X(1055),top-.013+.009/2,Z(-214.5));
    instanceTransform.rotation.set(0,0,0);
    instanceTransform.updateMatrix();
    shelfInstances.setMatrixAt(shelfIndex++,instanceTransform.matrix);
    for (let col=0; col<10; col++) {
      const z = Z(-442+col*50);
      const bagX = X(1058)-.046;
      const bagY = top-.11;
      instanceTransform.position.set(bagX,bagY,z);
      instanceTransform.rotation.set(0,0,0);
      instanceTransform.updateMatrix();
      bagBodies.setMatrixAt(bagIndex,instanceTransform.matrix);
      instanceTransform.position.set(bagX-.0135,bagY,z);
      instanceTransform.rotation.set(0,-Math.PI/2,0);
      instanceTransform.updateMatrix();
      bagFaces.setMatrixAt(bagIndex,instanceTransform.matrix);
      instanceTransform.position.set(X(1058)-.023,top-.011,z);
      instanceTransform.rotation.set(0,0,0);
      instanceTransform.updateMatrix();
      bagHooks.setMatrixAt(bagIndex,instanceTransform.matrix);
      bagIndex++;
    }
  }
  for (const item of [shelfInstances,bagBodies,bagFaces,bagHooks]) {
    item.instanceMatrix.needsUpdate = true;
    item.computeBoundingSphere();
  }

  for (const [parent,name,x,y,length,base] of [
    [leftWall,'左墙 · 仓库段',rearLeft[0]-10,rearLeft[1],storageFront-rearLeft[1],storageWallHeight],
    [leftWall,'左墙',rearLeft[0]-10,storageFront,streetLeft[1]-storageFront,.32],
    [rightWall,'右墙',...rearRight,rightWallDepth,.32],
  ]) {
    const height = roomHeight-base;
    const geometry = new THREE.BoxGeometry(10/storeData.scale.x,height,length/storeData.scale.y);
    const uv = geometry.attributes.uv;
    for (let i=0; i<8; i++) uv.setXY(i,uv.getX(i)*length/storeData.scale.y,uv.getY(i)*height);
    const wall = mesh(geometry,plasterMaterial,parent,name+' · 米白色稻草漆，墙顶标高 3.30 m。');
    wall.receiveShadow = !previewComponent;
    wall.position.set(X(x+5),base+height/2,Z(y+length/2));
  }

  const productSigns = new THREE.Group();
  scene.add(productSigns);
  // Stagger the signs in plan to preserve sightlines from the entrance.
  const {width:signPanelWidth,height:signPanelHeight,drop:signCableLength} = storeData.signSize;
  for (const [name,x,y,yaw] of storeData.signs) {
    const width = signPanelWidth;
    const height = signPanelHeight;
    const cableTop = roomHeight-signCableLength;
    const bottom = cableTop-height;
    const signY = bottom+height/2;
    const face = document.createElement('canvas');
    face.width = 768;
    face.height = 307;
    const ctx = face.getContext('2d');
    ctx.beginPath();
    ctx.roundRect(0,0,face.width,face.height,20);
    ctx.fillStyle = new THREE.Color(doorGreen).lerp(new THREE.Color('#b6c4b6'),.12).getStyle();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = '#849d8d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(12,12,face.width-24,face.height-24,13);
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 145px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.shadowColor = '#ffffff55';
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name,face.width/2,face.height/2);
    const texture = new THREE.CanvasTexture(face);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.12});
    const detail = `${name} · 松绿底、白色发光字吊牌，横长 ${width.toFixed(2)} m、竖高 ${height.toFixed(2)} m，吊线长 ${signCableLength.toFixed(2)} m，底边离地约 ${bottom.toFixed(2)} m。`;
    for (const side of [-1,1]) {
      const lettering = mesh(new THREE.PlaneGeometry(width,height),material,productSigns,detail);
      lettering.position.set(X(x),signY,Z(y)+side*.006);
      lettering.rotation.y = yaw+(side===1 ? 0 : Math.PI);
    }
    for (const offset of [-width*.27,width*.27]) {
      const cable = mesh(new THREE.CylinderGeometry(.004,.004,signCableLength,8),
        color('#403e36'),productSigns,detail);
      cable.position.set(X(x)+offset*Math.cos(yaw),(roomHeight+cableTop)/2,Z(y)-offset*Math.sin(yaw));
    }
  }

  const trackLights = new THREE.Group();
  scene.add(trackLights);
  const {xs,start,length,firstLamp,pitch,count,drop:trackDrop} = storeData.tracks;
  const trackHeight = roomHeight-trackDrop;
  const trackFinish = '#302c29';
  const trackInfo = '吊装轨道射灯 · 两排纵向布置；天花高 3.30 m，吊线长 0.30 m，轨道顶部离地 '+trackHeight.toFixed(2)+' m 示意。';
  const lensMaterial = new THREE.MeshStandardMaterial({
    color:'#fff1d6',emissive:'#ffdfa3',emissiveIntensity:.85
  });
  const vertical = new THREE.Vector3(0,1,0);
  for (const x of xs) {
    block(x-4,start,8,length,trackHeight-.025,.025,trackFinish,trackLights,trackInfo);
    for (const y of [-355,180,730,1280,1860]) {
      const rod = mesh(new THREE.CylinderGeometry(.009,.009,trackDrop,12),
        color(trackFinish),trackLights,trackInfo);
      rod.position.set(X(x),(roomHeight+trackHeight)/2,Z(y));
    }
    for (let index=0; index<count; index++) {
      const y = firstLamp + index*pitch;
      const leftTrack = x<574;
      const washWall = (leftTrack ? [3,5,7,8] : [2,4,7]).includes(index);
      const aimX = washWall ? (leftTrack ? 90 : 1058)
        : index%2===0 ? (leftTrack ? 185 : 985) : 574;
      const origin = new THREE.Vector3(X(x),trackHeight-.082,Z(y));
      const target = new THREE.Vector3(X(aimX),washWall ? 2.49 : .95,Z(y));
      const direction = target.clone().sub(origin).normalize();
      const head = mesh(new THREE.CylinderGeometry(.044,.046,.13,20),
        color(trackFinish),trackLights,trackInfo);
      head.position.copy(origin);
      head.quaternion.setFromUnitVectors(vertical,direction);
      const lens = mesh(new THREE.CylinderGeometry(.036,.036,.006,20),
        lensMaterial,trackLights,trackInfo);
      lens.quaternion.copy(head.quaternion);
      lens.position.copy(origin).addScaledVector(direction,.067);
      const spot = new THREE.SpotLight('#ffebd2',washWall ? 2.1 : 5.4,5,washWall ? .43 : .30,washWall ? .82 : .50,2);
      spot.position.copy(lens.position);
      spot.target.position.copy(target);
      trackLights.add(spot,spot.target);
    }
  }

  const heightGuide = new THREE.Group();
  scene.add(heightGuide);
  const rearCorners = [rearLeft,rearRight];
  const ceilingCorners = storeData.footprint;
  function guideLine(points, material) {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      points.map(([x,y,height]) => new THREE.Vector3(X(x),height,Z(y)))
    );
    const line = new THREE.Line(geometry,material);
    line.computeLineDistances();
    heightGuide.add(line);
  }
  const dashedGuide = new THREE.LineDashedMaterial({color:'#668579',dashSize:.10,gapSize:.055});
  const solidGuide = new THREE.LineBasicMaterial({color:'#254738'});
  guideLine([...ceilingCorners,ceilingCorners[0]].map(([x,y])=>[x,y,roomHeight]),dashedGuide);
  for (const [x,y] of rearCorners) guideLine([[x,y,0],[x,y,roomHeight]],dashedGuide);
  const [rightX,rearY] = rearRight;
  guideLine([[rightX+57,rearY,0],[rightX+57,rearY,roomHeight]],solidGuide);
  for (const level of [0,roomHeight]) guideLine([[rightX,rearY,level],[rightX+82,rearY,level]],solidGuide);
  badge(`总高 ${roomHeight.toFixed(2)} m`,rightX+92,rearY,roomHeight/2,heightGuide);
  controls.update({roomHeight});

  const ring = previewComponent ? catalogPreviewFixture : fixture('08');
  if (ring?.kind === 'tiered-island') {
    const ringInfo = ring.name+' · '+ring.info;
    withCatalogFixture(ring, () => {
      let base = 0;
      for (const [index,[height]] of storeData.island.tiers.entries()) {
        const shade = [wood,shelfWood,worktopWood][index];
        const outside = islandTierOutline(ring,index);
        const tier = slab(outside,[],base,height,shade,ringInfo);
        if (base>0) cabinetFinishRoles.set(tier.material, "islandTop");
        outline(tier);
        base += height;
      }
      const ringOutline = fixtureOutline(ring);
      const ringBaseHeight = storeData.island.tiers[0][0];
      for (const [top,bottom,face] of [[ringOutline[7],ringOutline[6],-1],[ringOutline[2],ringOutline[3],1]]) {
        const [x,y] = top;
        const length = bottom[1]-y;
        for (let bay=0; bay<4; bay++) {
          const z = y+(bay+.5)*length/4;
          const panel = mesh(new THREE.PlaneGeometry((length/4-7)/storeData.scale.y,ringBaseHeight),
            color(doorGreen),scene,ringInfo);
          panel.rotation.y = face*Math.PI/2;
          panel.position.set(X(x)+face*.001,ringBaseHeight/2,Z(z));
        }
      }
      badge('08',ring.x+ring.w/2,ring.y+ring.d/2,base+.17);
    });
    // 岛台同样是组件库构件：包成独立 Group，可以被选中、拖动、旋转。
    if (!previewComponent) wrapFixture(ring);
  }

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

  const views = {
    overview:[.63,.98,11.8,.5],
    entrance:[.055,.025,4.85,1.56],
    rear:[Math.PI+.23,.72,10,.5],
    top:[0,Math.PI/2-.002,11.7,.55]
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
  const panAxis = new THREE.Vector3();
  let renderedWidth = 0;
  let renderedHeight = 0;
  let renderedPixelRatio = 0;
  let pendingFrame = 0;
  let drag;
  let dragFixture;
  let hoverAt = 0;
  let tipTimer = 0;
  let wheelIdleTimer = 0;
  function requestDraw() {
    invalidateAnchorsIfMoved();
    if (!pendingFrame) pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      draw();
    });
  }
  let advanceModelFrame;
  let capturedView;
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
    const width = host.clientWidth;
    const height = host.clientHeight;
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
    const {captureSpatialAnchors} = await import('../../../渲染/空间锚点.js');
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
    span = Math.max(span,4.8/(host.clientWidth/host.clientHeight));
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
  const footprint = storeData.footprint ?? [];
  // 平面坐标不是毫米：1 单位 ≈ 3.93 mm（x）/ 3.73 mm（y），统一按 storeData.scale 换算。
  const toMetersX = units => units / storeData.scale.x;
  const toMetersY = units => units / storeData.scale.y;
  const mmToUnitsX = mm => mm / 1000 * storeData.scale.x;
  const mmToUnitsY = mm => mm / 1000 * storeData.scale.y;
  const edit = {active: false, selected: null, labelsVisible: true};
  const SNAP = 50; // 历史常量（平面单位），保留用于旧的空位搜索
  const SNAP_X = mmToUnitsX(10);      // 松手吸附 10 mm
  const SNAP_Y = mmToUnitsY(10);
  const NUDGE_X = mmToUnitsX(50);     // 方向键 50 mm
  const NUDGE_Y = mmToUnitsY(50);
  const NUDGE_FINE_X = mmToUnitsX(10);
  const NUDGE_FINE_Y = mmToUnitsY(10);
  const editorRay = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundHit = new THREE.Vector3();
  const selectionBox = new THREE.Box3();
  const selectionHelper = new THREE.Box3Helper(selectionBox, new THREE.Color('#c8551f'));
  selectionHelper.visible = false;
  selectionHelper.material.depthTest = false;
  selectionHelper.renderOrder = 6;
  scene.add(selectionHelper);

  const toWorld = (cx, cy) => new THREE.Vector3((cx - 574) / storeData.scale.x, 0, (cy - 749) / storeData.scale.y);
  const toPlanX = x => x * storeData.scale.x + 574;
  const toPlanY = z => z * storeData.scale.y + 749;

  function insideFootprint(cx, cy) {
    let inside = false;
    for (let i = 0, j = footprint.length - 1; i < footprint.length; j = i++) {
      const [xi, yi] = footprint[i];
      const [xj, yj] = footprint[j];
      if ((yi > cy) !== (yj > cy) && cx < (xj - xi) * (cy - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // 旋转 90° 的整数倍时平面包围盒的长宽互换。
  function rotatedHalf(f) {
    // 任意角度的轴对齐包围盒，90° 的整数倍只是它的特例。
    const rad = THREE.MathUtils.degToRad(Number(f.rot) || 0);
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    return {x: (f.w * cos + f.d * sin) / 2, y: (f.w * sin + f.d * cos) / 2};
  }

  // 中心与四个收缩后的角点都要落在店内，允许柜体贴墙，但不允许整件穿出。
  function fixtureReachable(cx, cy, f) {
    if (!footprint.length) return true;
    const half = rotatedHalf(f);
    const hx = Math.max(half.x - mmToUnitsX(40), 0);
    const hy = Math.max(half.y - mmToUnitsY(40), 0);
    return [[0, 0], [-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy]]
      .every(([dx, dy]) => insideFootprint(cx + dx, cy + dy));
  }

  // 拖到墙边时贴着墙滑动，而不是整件拒绝：先把中心夹回店内包围盒，再处理 L 形缺口。
  function clampCenter(f, cx, cy) {
    if (!footprint.length) return {x: cx, y: cy};
    const half = rotatedHalf(f);
    const xs = footprint.map(([x]) => x);
    const ys = footprint.map(([, y]) => y);
    let x = THREE.MathUtils.clamp(cx, Math.min(...xs) + half.x, Math.max(...xs) - half.x);
    let y = THREE.MathUtils.clamp(cy, Math.min(...ys) + half.y, Math.max(...ys) - half.y);
    if (y + half.y > 1779 && x - half.x < 196) x = 196 + half.x;
    return {x, y};
  }


  // 真实高度参与碰撞：每种构件给出底标高，只有垂直区间真正重叠才算撞。
  // 上柜（05A/06A）从 0.70 m 起、真空机坐在机架上、接油槽挂在腊肉架内。
  const BASE_ELEVATION = {upper: .70, vacuum: .84, 'drip-tray': .23};
  // 接油槽是挂在腊肉架里的配件；长沙主题墙是贴墙饰面，两者都不参与碰撞。
  const ACCESSORY_KINDS = new Set(['drip-tray']);
  const WALL_FINISH_KINDS = new Set(['changsha-wall']);
  const VERTICAL_TOLERANCE = .02; // m，接触不算重叠
  const OVERLAP_TOLERANCE = mmToUnitsX(30); // 30 mm：墙面饰面厚度与施工容差

  function verticalRange(f) {
    const base = BASE_ELEVATION[f.kind] ?? 0;
    const height = Number(f.height) > 0 ? Number(f.height) : 2.15;
    return {min: base, max: base + height};
  }

  function planBox(f, cx, cy) {
    const half = rotatedHalf(f);
    return {minX: cx - half.x, maxX: cx + half.x, minY: cy - half.y, maxY: cy + half.y};
  }

  // 返回挡路的构件；没有则 null。平面相交 + 垂直区间相交才算重叠。
  function findBlocker(f, cx, cy, ignore) {
    if (ACCESSORY_KINDS.has(f.kind) || WALL_FINISH_KINDS.has(f.kind)) return null;
    const a = planBox(f, cx, cy);
    const rangeA = verticalRange(f);
    for (const other of storeData.fixtures) {
      if (other === f || other.removed) continue;
      if (ignore?.has(other)) continue;
      if (ACCESSORY_KINDS.has(other.kind) || WALL_FINISH_KINDS.has(other.kind)) continue;
      const rangeB = verticalRange(other);
      const overlapHeight = Math.min(rangeA.max, rangeB.max) - Math.max(rangeA.min, rangeB.min);
      if (overlapHeight <= VERTICAL_TOLERANCE) continue;
      const b = planBox(other, other.x + other.w / 2, other.y + other.d / 2);
      const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const overlapZ = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
      if (overlapX > OVERLAP_TOLERANCE && overlapZ > OVERLAP_TOLERANCE) return other;
    }
    return null;
  }


  // 从 from 到 to 沿直线二分，找最远的可放置点：撞到柜子或墙就贴住停下。
  function isFreeCenter(f, x, y, ignore) {
    return fixtureReachable(x, y, f) && !findBlocker(f, x, y, ignore);
  }

  function slideUntilContact(f, from, to) {
    const free = (x, y) => isFreeCenter(f, x, y);
    if (free(to.x, to.y)) return {x: to.x, y: to.y};
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 14; i++) {
      const t = (lo + hi) / 2;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      if (free(x, y)) lo = t;
      else hi = t;
    }
    return {x: from.x + (to.x - from.x) * lo, y: from.y + (to.y - from.y) * lo};
  }

  function summarize(f) {
    const center = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    return {
      id: f.id, name: f.name, componentId: f.componentId ?? '', kind: f.kind ?? '',
      x: f.x, y: f.y, w: f.w, d: f.d, rot: Number(f.rot) || 0,
      // 以下为米：占位尺寸，以及距左墙（x=90）、入口侧墙（y=1982）的距离。
      width: toMetersX(f.w), depth: toMetersY(f.d),
      left: toMetersX(center.x - 90), front: toMetersY(1982 - center.y),
    };
  }

  // 拖动时量四边到最近邻件（含墙）的净距，投影成屏幕标签。
  const AISLE_HINT = .9;   // m，通道建议宽度
  const EQUAL_TOLERANCE = .02; // m，左右净距相差 2 cm 内视为等距

  function measureNeighbors(f, cx, cy) {
    const box = planBox(f, cx, cy);
    const result = {left: null, right: null, back: null, front: null};
    const consider = (side, gap, name) => {
      if (gap < 0) return;
      if (!result[side] || gap < result[side].gap) result[side] = {gap, name};
    };
    for (const other of storeData.fixtures) {
      if (other === f || other.removed || !fixtureGroups.has(other)) continue;
      if (ACCESSORY_KINDS.has(other.kind) || WALL_FINISH_KINDS.has(other.kind)) continue;
      const b = planBox(other, other.x + other.w / 2, other.y + other.d / 2);
      const sameRow = b.maxY > box.minY && b.minY < box.maxY;
      const sameColumn = b.maxX > box.minX && b.minX < box.maxX;
      if (sameRow) {
        if (b.maxX <= box.minX) consider('left', (box.minX - b.maxX) / storeData.scale.x, other.name ?? other.id);
        if (b.minX >= box.maxX) consider('right', (b.minX - box.maxX) / storeData.scale.x, other.name ?? other.id);
      }
      if (sameColumn) {
        if (b.maxY <= box.minY) consider('back', (box.minY - b.maxY) / storeData.scale.y, other.name ?? other.id);
        if (b.minY >= box.maxY) consider('front', (b.minY - box.maxY) / storeData.scale.y, other.name ?? other.id);
      }
    }
    // 四面墙
    consider('left', (box.minX - 90) / storeData.scale.x, '左墙');
    consider('right', (1058 - box.maxX) / storeData.scale.x, '右墙');
    consider('back', (box.minY + 484) / storeData.scale.y, '后墙');
    consider('front', (1982 - box.maxY) / storeData.scale.y, '前墙');
    return result;
  }

  const planToScreen = (planX, planY, height = .45) => {
    const rect = surface.getBoundingClientRect();
    const point = new THREE.Vector3(
      (planX - 574) / storeData.scale.x,
      height,
      (planY - 749) / storeData.scale.y,
    ).project(camera);
    return {
      x: (point.x + 1) / 2 * rect.width,
      y: (1 - point.y) / 2 * rect.height,
    };
  };

  function buildMeasureLabels(f) {
    const cx = f.x + f.w / 2;
    const cy = f.y + f.d / 2;
    const half = rotatedHalf(f);
    const neighbors = measureNeighbors(f, cx, cy);
    const labels = [];
    const pairs = [['left', 'right'], ['back', 'front']];
    for (const [first, second] of pairs) {
      const a = neighbors[first];
      const b = neighbors[second];
      const equal = a && b && Math.abs(a.gap - b.gap) <= EQUAL_TOLERANCE && a.gap > .005;
      // 同一轴只显示较窄的一侧，避免标签叠在一起；两侧等距时两个都显示并高亮。
      const shown = equal ? [[first, a], [second, b]]
        : [[first, a], [second, b]].filter(([, item]) => item)
          .sort((x, y) => x[1].gap - y[1].gap).slice(0, 1);
      for (const [side, item] of shown) {
        if (!item) continue;
        const horizontal = side === 'left' || side === 'right';
        const sign = side === 'left' || side === 'back' ? -1 : 1;
        const midX = horizontal ? cx + sign * (half.x + item.gap * storeData.scale.x / 2) : cx;
        const midY = horizontal ? cy : cy + sign * (half.y + item.gap * storeData.scale.y / 2);
        const screen = planToScreen(midX, midY);
        const text = item.gap < 1 ? Math.round(item.gap * 1000) + ' mm' : item.gap.toFixed(2) + ' m';
        labels.push({
          x: screen.x, y: screen.y, text,
          tone: equal ? 'equal' : item.gap < AISLE_HINT ? 'narrow' : 'normal',
          side,
        });
      }
    }
    return labels;
  }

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
    const patch = {
      fixtures: storeData.fixtures.filter(f => !f.removed && fixtureGroups.has(f)).map(summarize),
      selectionGap: selectionGap(),
    };
    if (markDirty) patch.layoutDirty = true;
    else patch.layoutDirty = false;
    controls.update(patch);
  }

  // 撤销/重做：只记录摆放状态，网格对象不重建，恢复时改回变换与显隐即可。
  const history = [];
  const future = [];
  function fixtureSnapshot() {
    return storeData.fixtures.map(f => ({
      id: f.id, x: f.x, y: f.y, rot: Number(f.rot) || 0, removed: Boolean(f.removed),
    }));
  }
  function syncHistoryState() {
    controls.update({canUndo: history.length > 0, canRedo: future.length > 0});
  }
  function pushHistory(snapshot) {
    history.push(snapshot ?? fixtureSnapshot());
    if (history.length > 60) history.shift();
    future.length = 0;
    syncHistoryState();
  }
  function restoreSnapshot(snapshot) {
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
      if (!group) continue;
      group.position.copy(toWorld(f.x + f.w / 2, f.y + f.d / 2));
      group.rotation.y = THREE.MathUtils.degToRad(f.rot);
      group.visible = !f.removed;
    }
    for (const item of [...selection]) if (item.removed) selection.delete(item);
    if (!selection.has(edit.selected)) edit.selected = selection.size ? [...selection].at(-1) : null;
    highlightKey = '';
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

  function setSelectionTint(valid) {
    const color = valid ? '#c8551f' : '#a4161a';
    selectionHelper.material.color.set(color);
    markerFill.color.set(color);
    markerLine.color.set(color);
  }

  // 落点指示：拖动时把"松手后的吸附位置"画成轮廓。
  // 画中心点会被柜子本身盖住，画轮廓才看得见，也不猜格子。
  // 与选中高亮（橙）和参考线（品红）区分开，落点用青蓝
  const landingMaterial = new THREE.MeshBasicMaterial({
    color: '#0891b2', transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide,
  });
  const landingBar = new THREE.PlaneGeometry(1, 1);
  const landingStrips = Array.from({length: 4}, () => {
    const strip = new THREE.Mesh(landingBar, landingMaterial);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = .045;
    strip.visible = false;
    strip.renderOrder = 9;
    strip.userData.noPick = true;
    scene.add(strip);
    return strip;
  });

  // 复现松手时的落位逻辑：能放就吸附落位，放不下就从"上一处合法位置"贴住障碍停下。
  function predictLanding(f, fallback) {
    const centre = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const point = clampCenter(f, centre.x, centre.y);
    const cx = Math.round(point.x / SNAP_X) * SNAP_X;
    const cy = Math.round(point.y / SNAP_Y) * SNAP_Y;
    if (isFreeCenter(f, cx, cy)) return {x: cx, y: cy, blocked: false};
    const from = fallback && isFreeCenter(f, fallback.x, fallback.y)
      ? fallback
      : {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const stop = slideUntilContact(f, from, {x: cx, y: cy});
    const snapped = {
      x: Math.round(stop.x / SNAP_X) * SNAP_X,
      y: Math.round(stop.y / SNAP_Y) * SNAP_Y,
    };
    const raw = isFreeCenter(f, snapped.x, snapped.y) ? snapped : stop;
    const final = clampCenter(f, raw.x, raw.y);
    return {x: final.x, y: final.y, blocked: true};
  }

  function updateLanding(f, fallback) {
    const predicted = predictLanding(f, fallback);
    const half = rotatedHalf(f);
    const left = (predicted.x - half.x - 574) / storeData.scale.x;
    const right = (predicted.x + half.x - 574) / storeData.scale.x;
    const back = (predicted.y - half.y - 749) / storeData.scale.y;
    const front = (predicted.y + half.y - 749) / storeData.scale.y;
    const width = right - left;
    const depth = front - back;
    const thickness = mmToUnitsX(70) / storeData.scale.x;
    const place = (strip, x, z, sx, sz) => {
      strip.position.x = x; strip.position.z = z;
      strip.scale.set(sx, sz, 1);
      strip.visible = true;
    };
    place(landingStrips[0], left, (back + front) / 2, thickness, depth);
    place(landingStrips[1], right, (back + front) / 2, thickness, depth);
    place(landingStrips[2], (left + right) / 2, back, width, thickness);
    place(landingStrips[3], (left + right) / 2, front, width, thickness);
    landingMaterial.color.set(predicted.blocked ? '#b91c1c' : '#0891b2');
    return predicted;
  }

  function hideLanding() {
    for (const strip of landingStrips) strip.visible = false;
  }

  // 整组拖动时的包围框：四条贴地细条，避免 1px 线在缩略下看不见。
  const groupBoxMaterial = new THREE.MeshBasicMaterial({
    color: '#0f766e', transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide,
  });
  const groupBoxBar = new THREE.PlaneGeometry(1, 1);
  const groupBoxStrips = Array.from({length: 4}, () => {
    const strip = new THREE.Mesh(groupBoxBar, groupBoxMaterial);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = .04;
    strip.visible = false;
    strip.renderOrder = 9;
    strip.userData.noPick = true;
    scene.add(strip);
    return strip;
  });

  function updateGroupBox(members) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const f of members) {
      const box = planBox(f, f.x + f.w / 2, f.y + f.d / 2);
      minX = Math.min(minX, box.minX); maxX = Math.max(maxX, box.maxX);
      minY = Math.min(minY, box.minY); maxY = Math.max(maxY, box.maxY);
    }
    if (!Number.isFinite(minX)) return;
    const thickness = mmToUnitsX(40) / storeData.scale.x;
    const left = (minX - 574) / storeData.scale.x;
    const right = (maxX - 574) / storeData.scale.x;
    const back = (minY - 749) / storeData.scale.y;
    const front = (maxY - 749) / storeData.scale.y;
    const width = right - left;
    const depth = front - back;
    const place = (strip, x, z, sx, sz) => {
      strip.position.x = x; strip.position.z = z;
      strip.scale.set(sx, sz, 1);
      strip.visible = true;
    };
    place(groupBoxStrips[0], left, (back + front) / 2, thickness, depth);
    place(groupBoxStrips[1], right, (back + front) / 2, thickness, depth);
    place(groupBoxStrips[2], (left + right) / 2, back, width, thickness);
    place(groupBoxStrips[3], (left + right) / 2, front, width, thickness);
    void width;
  }

  function hideGroupBox() {
    for (const strip of groupBoxStrips) strip.visible = false;
  }

  // 地面网格：1 m 一张贴图，按门店轮廓铺，只在编辑模式出现，拖动时加深。
  function createGridTexture() {
    const size = 64;                // 64 px = 1 m，接近屏幕像素比，细线不会被 mipmap 抹掉
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const art = canvas.getContext('2d');
    art.clearRect(0, 0, size, size);
    const draw = (offset, width, alpha) => {
      art.strokeStyle = `rgba(15, 60, 45, ${alpha})`;
      art.lineWidth = width;
      art.beginPath();
      art.moveTo(offset + .5, 0);
      art.lineTo(offset + .5, size);
      art.moveTo(0, offset + .5);
      art.lineTo(size, offset + .5);
      art.stroke();
    };
    for (const step of [0.25, 0.5, 0.75]) draw(step * size, 1.6, .38);
    draw(0, 2.8, .7);                // 每米主线
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  function createFloorGrid() {
    const points = storeData.footprint ?? [];
    if (!points.length) return null;
    const shape = new THREE.Shape();
    points.forEach(([x, y], index) => {
      if (index) shape.lineTo(X(x), -Z(y));
      else shape.moveTo(X(x), -Z(y));
    });
    const geometry = new THREE.ShapeGeometry(shape);
    const material = new THREE.MeshBasicMaterial({
      map: createGridTexture(), transparent: true, opacity: .28,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = .006;
    mesh.renderOrder = 1;
    mesh.visible = false;
    mesh.userData.noPick = true;
    scene.add(mesh);
    return mesh;
  }
  const floorGrid = previewComponent ? null : createFloorGrid();

  function setGridMode(mode) {
    if (!floorGrid) return;
    if (mode === 'off') {
      floorGrid.visible = false;
      return;
    }
    floorGrid.visible = true;
    floorGrid.material.opacity = mode === 'drag' ? .62 : .28;
  }

  // 对齐参考线：拖动时把构件的边/中线与相邻构件、墙线对齐并磁吸。
  // 用贴地的细长面片而不是 1px 线，任何缩放下都看得清。
  const GUIDE_COLOR = '#d946ef';
  const guideMaterial = new THREE.MeshBasicMaterial({
    color: GUIDE_COLOR, transparent: true, opacity: .9, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
  });
  const guidePlane = new THREE.PlaneGeometry(1, 1);
  const guideVertical = new THREE.Mesh(guidePlane, guideMaterial);
  const guideHorizontal = new THREE.Mesh(guidePlane, guideMaterial);
  for (const strip of [guideVertical, guideHorizontal]) {
    strip.rotation.x = -Math.PI / 2;
    strip.renderOrder = 8;
    strip.visible = false;
    strip.frustumCulled = false;
    scene.add(strip);
  }
  const GUIDE_WIDTH = mmToUnitsX(60) / storeData.scale.x; // 60 mm 宽
  const GUIDE_DEPTH = (1982 - (-484)) / storeData.scale.y;
  const GUIDE_SPAN = (1058 - 90) / storeData.scale.x;
  const GUIDE_CENTER_Z = 749 / storeData.scale.y - 749 / storeData.scale.y;
  const GUIDE_CENTER_X = 574 / storeData.scale.x - 574 / storeData.scale.x;

  function guideCandidates() {
    const xs = [90, 1058];
    const ys = [-484, 1982];
    for (const other of storeData.fixtures) {
      if (other.removed || !fixtureGroups.has(other) || other === edit.selected) continue;
      const half = rotatedHalf(other);
      const cx = other.x + other.w / 2;
      const cy = other.y + other.d / 2;
      xs.push(cx - half.x, cx, cx + half.x);
      ys.push(cy - half.y, cy, cy + half.y);
    }
    return {xs, ys};
  }

  function alignToGuides(f, cx, cy, threshold) {
    const half = rotatedHalf(f);
    const {xs, ys} = guideCandidates();
    let bestX = null;
    let bestY = null;
    for (const edge of [cx - half.x, cx, cx + half.x]) {
      for (const line of xs) {
        const distance = Math.abs(edge - line);
        if (distance <= threshold && (!bestX || distance < bestX.distance)) {
          bestX = {distance, delta: line - edge, line};
        }
      }
    }
    for (const edge of [cy - half.y, cy, cy + half.y]) {
      for (const line of ys) {
        const distance = Math.abs(edge - line);
        if (distance <= threshold && (!bestY || distance < bestY.distance)) {
          bestY = {distance, delta: line - edge, line};
        }
      }
    }
    return {
      cx: cx + (bestX?.delta ?? 0),
      cy: cy + (bestY?.delta ?? 0),
      guideX: bestX?.line,
      guideY: bestY?.line,
    };
  }

  function drawGuides(guideX, guideY) {
    guideVertical.visible = guideX !== undefined;
    guideHorizontal.visible = guideY !== undefined;
    if (guideX !== undefined) {
      guideVertical.position.set((guideX - 574) / storeData.scale.x, .09, GUIDE_CENTER_Z);
      guideVertical.scale.set(GUIDE_WIDTH, GUIDE_DEPTH, 1);
    }
    if (guideY !== undefined) {
      guideHorizontal.position.set(GUIDE_CENTER_X, .09, (guideY - 749) / storeData.scale.y);
      guideHorizontal.scale.set(GUIDE_SPAN, GUIDE_WIDTH, 1);
    }
  }

  // 多选：selection 是集合，edit.selected 是"主选件"（面板与包围盒用）。
  const selection = new Set();
  let highlighted = [];
  let highlightKey = '';
  function applyHighlight() {
    const key = [...selection].map(f => f.id).sort().join(',');
    if (key === highlightKey) return;
    highlightKey = key;
    for (const entry of highlighted) {
      const {material, emissive, intensity} = entry.highlight;
      if (emissive) material.emissive.copy(emissive);
      else material.emissive?.set(0x000000);
      material.emissiveIntensity = intensity ?? 1;
    }
    highlighted = [];
    for (const fixture of selection) {
      fixtureGroups.get(fixture)?.traverse(item => {
        const entry = item.userData.highlight;
        if (!entry) return;
        // 跨构件共享的材质不染色，否则会连带点亮别的柜子。
        if ((materialOwners.get(entry.material)?.size ?? 0) > 1) return;
        entry.material.emissive?.set('#c8551f');
        entry.material.emissiveIntensity = selection.size > 1 ? .22 : .32;
        highlighted.push({highlight: entry});
      });
    }
  }

  function updateSelection() {
    applyHighlight();
    for (const [item, marker] of markerByFixture) marker.visible = selection.has(item);
    const group = edit.selected && fixtureGroups.get(edit.selected);
    if (!group) {
      selectionHelper.visible = false;
      return;
    }
    selectionBox.setFromObject(group);
    selectionHelper.visible = true;
  }

  function selectFixture(f, additive = false) {
    setHover(null);
    if (!f) selection.clear();
    else if (additive) {
      if (selection.has(f)) selection.delete(f);
      else selection.add(f);
    } else {
      selection.clear();
      selection.add(f);
    }
    edit.selected = f && selection.has(f) ? f : (selection.size ? [...selection].at(-1) : null);
    if (edit.selected) setSelectionTint(true);
    controls.update({
      selectedFixture: edit.selected ? summarize(edit.selected) : null,
      selectedCount: selection.size,
      selectedIds: [...selection].map(item => item.id),
      selectionGap: selectionGap(),
    });
    updateSelection();
    requestDraw();
  }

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

  function pointerToNdc(clientX, clientY) {
    const rect = surface.getBoundingClientRect();
    return new THREE.Vector2(
      (clientX - rect.left) / rect.width * 2 - 1,
      1 - (clientY - rect.top) / rect.height * 2,
    );
  }

  function groundPoint(clientX, clientY) {
    editorRay.setFromCamera(pointerToNdc(clientX, clientY), camera);
    return editorRay.ray.intersectPlane(groundPlane, groundHit) ? groundHit.clone() : null;
  }

  function pickFixture(clientX, clientY) {
    const targets = [];
    for (const [fixtureItem, group] of fixtureGroups) {
      if (fixtureItem.removed || !group.visible) continue;
      group.traverseVisible(item => { if (item.isMesh && !item.userData.noPick) targets.push(item); });
    }
    editorRay.setFromCamera(pointerToNdc(clientX, clientY), camera);
    const hit = editorRay.intersectObjects(targets, false)[0];
    if (hit) return meshToFixture.get(hit.object) ?? null;
    // 细长构件（挂腊肉架、接油槽）很难点到，退化成按屏幕距离就近拾取。
    const rect = surface.getBoundingClientRect();
    let best = null;
    let bestDistance = 18;
    for (const [fixtureItem, group] of fixtureGroups) {
      if (fixtureItem.removed || !group.visible) continue;
      const point = group.position.clone().project(camera);
      if (Math.abs(point.z) > 1) continue;
      const dx = (point.x + 1) / 2 * rect.width + rect.left - clientX;
      const dy = (1 - point.y) / 2 * rect.height + rect.top - clientY;
      const distance = Math.hypot(dx, dy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = fixtureItem;
      }
    }
    return best;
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
      const group = fixtureGroups.get(f);
      if (group) group.visible = false;
    }
    selection.clear();
    edit.selected = null;
    highlightKey = '';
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
    const group = fixtureGroups.get(f);
    if (group) group.visible = false;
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
    const point = dropPoint ? {x: toPlanX(dropPoint.x), y: toPlanY(dropPoint.z)} : {x: 574, y: 749};
    const f = resolveFixture({id: nextFixtureId(), componentId, info: '编辑模式新增'}, storeData.scale);
    Object.defineProperty(f, 'rawKeys', {
      value: new Set(['id', 'componentId', 'name', 'info']), enumerable: false, configurable: true,
    });
    let cx = Math.round(point.x / SNAP_X) * SNAP_X;
    let cy = Math.round(point.y / SNAP_Y) * SNAP_Y;
    if (!fixtureReachable(cx, cy, f)) {
      cx = 574;
      cy = 749;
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

  let hoveredFixture = null;
  function setHover(fixture) {
    if (hoveredFixture === fixture) return;
    const restore = target => {
      if (!target || target === edit.selected) return;
      fixtureGroups.get(target)?.traverse(item => {
        const entry = item.userData.highlight;
        if (!entry) return;
        if ((materialOwners.get(entry.material)?.size ?? 0) > 1) return;
        if (entry.emissive) entry.material.emissive.copy(entry.emissive);
        else entry.material.emissive?.set(0x000000);
        entry.material.emissiveIntensity = entry.intensity ?? 1;
      });
    };
    restore(hoveredFixture);
    hoveredFixture = fixture;
    if (fixture && fixture !== edit.selected) {
      fixtureGroups.get(fixture)?.traverse(item => {
        const entry = item.userData.highlight;
        if (!entry) return;
        if ((materialOwners.get(entry.material)?.size ?? 0) > 1) return;
        entry.material.emissive?.set('#c8551f');
        entry.material.emissiveIntensity = .14;
      });
      requestDraw();
    }
  }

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
  controls.actions.distributeSelection = axis => {
    const members = [...selection].filter(f => fixtureGroups.has(f) && !f.removed);
    if (members.length < 3) {
      controls.update({message: '至少选 3 件才能等距分布。'});
      return false;
    }
    const horizontal = axis !== 'y';
    const size = f => horizontal ? rotatedHalf(f).x * 2 : rotatedHalf(f).y * 2;
    const center = f => horizontal ? f.x + f.w / 2 : f.y + f.d / 2;
    const sorted = [...members].sort((a, b) => center(a) - center(b));
    const first = sorted[0];
    const last = sorted.at(-1);
    const span = center(last) - center(first);
    const totalSize = sorted.slice(1, -1).reduce((sum, f) => sum + size(f), 0);
    const gap = (span - size(first) / 2 - size(last) / 2 - totalSize) / (sorted.length - 1);
    if (gap < 0) {
      controls.update({message: '空间不够，放不下等距排列。'});
      return false;
    }
    const before = fixtureSnapshot();
    let cursor = center(first) + size(first) / 2 + gap;
    const targets = [];
    for (const f of sorted.slice(1, -1)) {
      targets.push([f, cursor + size(f) / 2]);
      cursor += size(f) + gap;
    }
    // 全部目标位置都合法才应用，否则整组不动。
    const group = new Set(members);
    for (const [f, target] of targets) {
      const cx = horizontal ? target : f.x + f.w / 2;
      const cy = horizontal ? f.y + f.d / 2 : target;
      if (!isFreeCenter(f, cx, cy, group)) {
        controls.update({message: '等距排列会和别的构件重叠，已放弃。'});
        return false;
      }
    }
    for (const [f, target] of targets) {
      const cx = horizontal ? target : f.x + f.w / 2;
      const cy = horizontal ? f.y + f.d / 2 : target;
      placeFixtureRaw(f, cx, cy);
    }
    pushHistory(before);
    publishFixtures();
    updateSelection();
    controls.update({message: `已按${horizontal ? '水平' : '垂直'}等距排列 ${members.length} 件。`});
    requestDraw();
    return true;
  };

  // 一键贴墙对齐：左/右/入口/后墙，或沿左右墙居中。
  controls.actions.alignFixtureTo = (id, edge) => {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const half = rotatedHalf(f);
    const before = fixtureSnapshot();
    const previous = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const targets = {
      left: {x: 90 + half.x, y: previous.y},
      right: {x: 1058 - half.x, y: previous.y},
      front: {x: previous.x, y: 1982 - half.y},
      back: {x: previous.x, y: -484 + half.y},
      center: {x: (90 + 1058) / 2, y: previous.y},
      middle: {x: previous.x, y: (-484 + 1982) / 2},
    };
    const target = targets[edge];
    if (!target) return false;
    if (!setFixtureCenter(f, target.x, target.y)) {
      const blockedBy = lastBlocker;
      setFixtureCenter(f, previous.x, previous.y);
      setSelectionTint(true);
      controls.update({message: blockedBy
        ? `对齐后会和「${blockedBy.name}」重叠，已保持原位。`
        : '对齐后超出店内范围，已保持原位。'});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f), message: '已对齐。'});
    requestDraw();
    return true;
  };

  // 整组位移：二分出"全组都合法"的最大比例后应用。
  function moveGroupBy(members, dx, dy) {
    const group = new Set(members);
    const origins = new Map(members.map(f => [f, {x: f.x + f.w / 2, y: f.y + f.d / 2}]));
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

  controls.actions.alignSelection = (edge) => {
    const members = [...selection].filter(f => fixtureGroups.has(f) && !f.removed);
    if (!members.length) return false;
    const before = fixtureSnapshot();
    if (members.length === 1) return controls.actions.alignFixtureTo(members[0].id, edge);
    const boxes = members.map(f => planBox(f, f.x + f.w / 2, f.y + f.d / 2));
    const bounds = {
      minX: Math.min(...boxes.map(b => b.minX)),
      maxX: Math.max(...boxes.map(b => b.maxX)),
      minY: Math.min(...boxes.map(b => b.minY)),
      maxY: Math.max(...boxes.map(b => b.maxY)),
    };
    let applied = 1;
    if (edge === 'left' || edge === 'right' || edge === 'center') {
      const targetMin = edge === 'left' ? 90 : edge === 'right' ? 1058 - (bounds.maxX - bounds.minX) : (90 + 1058) / 2 - (bounds.maxX - bounds.minX) / 2;
      applied = moveGroupBy(members, targetMin - bounds.minX, 0);
    } else if (edge === 'front' || edge === 'back' || edge === 'middle') {
      const targetMin = edge === 'front' ? 1982 - (bounds.maxY - bounds.minY) : edge === 'back' ? -484 : (-484 + 1982) / 2 - (bounds.maxY - bounds.minY) / 2;
      applied = moveGroupBy(members, 0, targetMin - bounds.minY);
    } else if (edge === 'edge-left' || edge === 'edge-right' || edge === 'edge-front' || edge === 'edge-back') {
      // 组内对齐：把每个构件的对应边对齐到组的包围盒边。
      for (const f of members) {
        const box = planBox(f, f.x + f.w / 2, f.y + f.d / 2);
        const dx = edge === 'edge-left' ? bounds.minX - box.minX : edge === 'edge-right' ? bounds.maxX - box.maxX : 0;
        const dy = edge === 'edge-front' ? bounds.maxY - box.maxY : edge === 'edge-back' ? bounds.minY - box.minY : 0;
        if (dx || dy) setFixtureCenter(f, f.x + f.w / 2 + dx, f.y + f.d / 2 + dy);
      }
    } else {
      return false;
    }
    if (applied <= 0) {
      for (const item of before) {
        const f = storeData.fixtures.find(x => x.id === item.id);
        const group = f && fixtureGroups.get(f);
        if (!f || !group) continue;
        f.x = item.x; f.y = item.y;
        group.position.copy(toWorld(f.x + f.w / 2, f.y + f.d / 2));
      }
      controls.update({message: '那里放不下这一组，位置没变。'});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(edit.selected), message: `已对齐 ${members.length} 件。`});
    updateSelection();
    requestDraw();
    return true;
  };

  // 任意角度旋转（含碰撞回退），供面板角度输入与 [ ] 微调使用。
  controls.actions.setFixtureAngle = (id, degrees) => {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const target = ((Math.round(Number(degrees)) % 360) + 360) % 360;
    if (!Number.isFinite(target) || target === (Number(f.rot) || 0)) return true;
    const before = fixtureSnapshot();
    const previous = Number(f.rot) || 0;
    f.rot = target;
    group.rotation.y = THREE.MathUtils.degToRad(target);
    if (!setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2)) {
      const blockedBy = lastBlocker;
      f.rot = previous;
      group.rotation.y = THREE.MathUtils.degToRad(previous);
      setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2);
      controls.update({message: blockedBy
        ? `转到 ${target}° 会和「${blockedBy.name}」重叠。`
        : `转到 ${target}° 会超出店内。`});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f), message: ''});
    requestDraw();
    return true;
  };

  // 面板数值定位：距左墙、距入口（米）。
  controls.actions.setFixtureWalls = (id, walls) => {
    const f = storeData.fixtures.find(item => item.id === id);
    if (!f || !fixtureGroups.has(f)) return false;
    const before = fixtureSnapshot();
    const previous = {x: f.x + f.w / 2, y: f.y + f.d / 2};
    const left = Number(walls.left);
    const front = Number(walls.front);
    if (!Number.isFinite(left) || !Number.isFinite(front)) return false;
    const cx = 90 + left * storeData.scale.x;
    const cy = 1982 - front * storeData.scale.y;
    const ok = setFixtureCenter(f, cx, cy);
    if (!ok) {
      const blockedBy = lastBlocker;
      setFixtureCenter(f, previous.x, previous.y);
      setSelectionTint(true);
      controls.update({message: blockedBy
        ? `那个位置会被「${blockedBy.name}」占用。`
        : '那个位置已经贴到墙外了。'});
      requestDraw();
      return false;
    }
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f), message: ''});
    requestDraw();
    return true;
  };

  // 面板直接设定朝向（0/90/180/270）。
  controls.actions.setFixtureRotation = (id, degrees) => {
    const f = storeData.fixtures.find(item => item.id === id);
    const group = f && fixtureGroups.get(f);
    if (!group) return false;
    const target = ((Math.round(Number(degrees) / 90) * 90) % 360 + 360) % 360;
    if (target === (Number(f.rot) || 0)) return true;
    const before = fixtureSnapshot();
    const previous = Number(f.rot) || 0;
    f.rot = target;
    group.rotation.y = THREE.MathUtils.degToRad(target);
    if (!setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2)) {
      f.rot = previous;
      group.rotation.y = THREE.MathUtils.degToRad(previous);
      setFixtureCenter(f, f.x + f.w / 2, f.y + f.d / 2);
      controls.update({message: `旋转会和「${lastBlocker?.name ?? '相邻柜体'}」重叠。`});
      requestDraw();
      return false;
    }
    setSelectionTint(true);
    pushHistory(before);
    publishFixtures();
    controls.update({selectedFixture: summarize(f)});
    requestDraw();
    return true;
  };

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
          if (ACCESSORY_KINDS.has(a.kind) || ACCESSORY_KINDS.has(b.kind)) continue;
          if (WALL_FINISH_KINDS.has(a.kind) || WALL_FINISH_KINDS.has(b.kind)) continue;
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
    controls.actions.debugBox = id => {
      const f = storeData.fixtures.find(item => item.id === id);
      if (!f) return null;
      const half = rotatedHalf(f);
      const cx = f.x + f.w / 2;
      const cy = f.y + f.d / 2;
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
        hovered: hoveredFixture?.id ?? null,
        fixtures: fixtureGroups.size,
      };
    };
  }
  function serializeFixtures() {
    const round = value => Math.round(value * 100) / 100;
    return storeData.fixtures.filter(f => !f.removed).map(f => {
      const out = {};
      for (const key of f.rawKeys ?? []) {
        if (key === 'x' || key === 'y' || f[key] === undefined) continue;
        out[key] = f[key];
      }
      out.x = round(f.x);
      out.y = round(f.y);
      if (Number(f.rot)) out.rot = Number(f.rot);
      return out;
    });
  }
  controls.actions.saveLayout = async () => {
    const store = controls.getSnapshot().storeName;
    if (!store) throw new Error('缺少门店名称，无法保存布局。');
    await saveFixturesDraft(store, serializeFixtures());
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

  const surface = renderer.domElement;
  // 触屏：双指缩放 + 平移。指针事件统一处理，指针捕获阶段先拦下来。
  const touches = new Map();
  let pinch = null;
  const pinchMid = () => {
    const [a, b] = [...touches.values()];
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      mid: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2},
    };
  };
  surface.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (touches.size === 2) {
      const state2 = pinchMid();
      pinch = {distance: Math.max(state2.distance, 1), mid: state2.mid, span};
      dragFixture = null;
      drag = null;
      tip.hidden = true;
    }
  }, true);
  surface.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch' || !touches.has(event.pointerId)) return;
    touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (!pinch || touches.size < 2) return;
    const state2 = pinchMid();
    span = THREE.MathUtils.clamp(pinch.span * (pinch.distance / Math.max(state2.distance, 1)), 2.8, 21);
    const metersPerPixel = span / host.clientHeight;
    const dx = state2.mid.x - pinch.mid.x;
    const dy = state2.mid.y - pinch.mid.y;
    panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld, 0), -dx * metersPerPixel);
    panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld, 1), dy * metersPerPixel);
    pinch.mid = state2.mid;
    requestDraw();
  }, true);
  const endTouch = event => {
    if (event.pointerType !== 'touch') return;
    touches.delete(event.pointerId);
    if (touches.size < 2) pinch = null;
  };
  surface.addEventListener('pointerup', endTouch, true);
  surface.addEventListener('pointercancel', endTouch, true);
  // 右键用于转视角，屏蔽画布右键菜单。
  surface.addEventListener('contextmenu', event => event.preventDefault());
  surface.addEventListener('pointerdown',event=>{
    if (pinch || drag || dragFixture) return;
    const button = event.button;
    if (![0, 1, 2].includes(button)) return;
    // 编辑模式：构件上左键拖动=移动（Shift 为多选）；空白处左键拖动=转视角；Shift/中键拖空白=平移。
    if (button === 0 && edit.active) {
      const picked = pickFixture(event.clientX, event.clientY);
      if (picked) {
        // Shift 点选多选；已多选时点中组内构件保持整组。
        if (event.shiftKey) selectFixture(picked, true);
        else if (!selection.has(picked) || selection.size === 1) selectFixture(picked);
        setHover(null);
        const point = groundPoint(event.clientX, event.clientY);
        const members = [...selection];
        const origins = new Map(members.map(item => [item, {
          x: item.x + item.w / 2, y: item.y + item.d / 2,
        }]));
        dragFixture = {
          id: event.pointerId, fixture: picked, x: event.clientX, y: event.clientY,
          moved: false, panelAt: 0, before: fixtureSnapshot(),
          members, origins, set: new Set(members),
          startPlan: point ? {x: toPlanX(point.x), y: toPlanY(point.z)} : {x: 0, y: 0},
          origin: {x: picked.x + picked.w / 2, y: picked.y + picked.d / 2},
          lastValid: {x: picked.x + picked.w / 2, y: picked.y + picked.d / 2},
        };
        surface.style.cursor = 'grabbing';
        setGridMode('drag');
        dragFixture.landing = updateLanding(picked, dragFixture.lastValid);   // 按下即标出落点
        surface.setPointerCapture(event.pointerId);
        return;
      }
      // 空白处：不拦，继续走下面的相机拖动；松手没移动才取消选择。
    }
    const panMode = Boolean(controls.getSnapshot().pan) || event.shiftKey || button === 1;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,pan:panMode};
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove',event=>{
    if (pinch) return;
    if (dragFixture?.id === event.pointerId) {
      const dx = event.clientX - dragFixture.x;
      const dy = event.clientY - dragFixture.y;
      if (!dragFixture.moved && Math.hypot(dx, dy) < 3) return;
      dragFixture.moved = true;
      const point = groundPoint(event.clientX, event.clientY);
      if (point) {
        const fixture = dragFixture.fixture;
        const threshold = 8 * (span / host.clientHeight) * storeData.scale.x;
        const planX = toPlanX(point.x);
        const planY = toPlanY(point.z);

        // 多选：整组按同一位移移动，二分出"全组都放得下"的最大比例。
        if (dragFixture.members.length > 1) {
          const delta = {x: planX - dragFixture.startPlan.x, y: planY - dragFixture.startPlan.y};
          const group = dragFixture.set;
          const fits = t => dragFixture.members.every(f => {
            const o = dragFixture.origins.get(f);
            return isFreeCenter(f, o.x + delta.x * t, o.y + delta.y * t, group);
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
          for (const f of dragFixture.members) {
            const o = dragFixture.origins.get(f);
            placeFixtureRaw(f, o.x + delta.x * low, o.y + delta.y * low);
          }
          updateSelection();
          updateGroupBox(dragFixture.members);
          setSelectionTint(low > 0 || delta.x === 0 && delta.y === 0);
          drawGuides();
          const now = performance.now();
          if (now - dragFixture.panelAt > 120) {
            dragFixture.panelAt = now;
            controls.update({selectedFixture: summarize(fixture)});
          }
          tip.textContent = `已选 ${dragFixture.members.length} 件 · 拖动整组移动`;
          tip.hidden = false;
          requestDraw();
          return;
        }

        // 单选：跟手移动，同时吸附到相邻构件与墙线的边/中线；松手再对齐网格。
        // 保持"按下点与构件中心的差值"，避免大柜体跳到光标下。
        let cx = planX + (dragFixture.origin.x - dragFixture.startPlan.x);
        let cy = planY + (dragFixture.origin.y - dragFixture.startPlan.y);
        const aligned = alignToGuides(fixture, cx, cy, threshold);
        cx = aligned.cx;
        cy = aligned.cy;
        drawGuides(aligned.guideX, aligned.guideY);
        const valid = setFixtureCenter(fixture, cx, cy);
        if (valid) dragFixture.lastValid = {x: cx, y: cy};
        dragFixture.landing = updateLanding(fixture, dragFixture.lastValid);
        // 面板数字节流刷新，避免每帧重渲染侧栏。
        const now = performance.now();
        if (now - dragFixture.panelAt > 100) {
          dragFixture.panelAt = now;
          controls.update({selectedFixture: summarize(fixture), dragMeasure: buildMeasureLabels(fixture)});
        }
        const live = summarize(fixture);
        const hint = lastBlocker
          ? ` · 与「${lastBlocker.name}」重叠，松手会退回上一处空位`
          : valid ? '' : ' · 超出店内范围，松手会贴回墙边';
        tip.textContent = `${fixture.name} · 距左墙 ${live.left.toFixed(2)} m · 距入口 ${live.front.toFixed(2)} m${hint}`;
        tip.hidden = false;
        requestDraw();
      }
      return;
    }
    if (drag?.id!==event.pointerId) {
      // 编辑模式下悬停在构件上给抓手光标，方便判断能不能拖。
      if (edit.active && !drag) {
        const now = performance.now();
        if (now - hoverAt > 100) {
          hoverAt = now;
          const picked = pickFixture(event.clientX, event.clientY);
          surface.style.cursor = picked ? 'grab' : 'default';
          setHover(picked);
        }
      }
      return;
    }
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<4) return;
    if (drag.pan || event.shiftKey) {
      const metersPerPixel=span/host.clientHeight;
      panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld,0),-dx*metersPerPixel);
      panOffset.addScaledVector(panAxis.setFromMatrixColumn(camera.matrixWorld,1),dy*metersPerPixel);
    } else {
      angle-=dx*.009;
      elevation=THREE.MathUtils.clamp(elevation+dy*.009,-.22,Math.PI/2-.002);
    }
    Object.assign(drag,{x:event.clientX,y:event.clientY,moved:true});
    tip.hidden=true;
    requestDraw();
  });
  surface.addEventListener('pointerup',event=>{
    if (dragFixture?.id === event.pointerId) {
      const {moved, fixture, before: historyBefore, origin, lastValid, members, set, origins, landing: landingTarget} = dragFixture;
      dragFixture = null;
      surface.style.cursor = '';
      setGridMode(edit.active ? 'idle' : 'off');
      hideLanding();
      hideGroupBox();
      drawGuides();
      tip.hidden = true;
      controls.update({dragMeasure: []});
      if (moved && members.length > 1) {
        // 整组落位：逐个吸附网格，任一件放不下就整组保持当前（已是最远合法位置）。
        // 整组保持形状：用主选件算出一次吸附位移，整组一起搬。
        const anchorNow = {x: fixture.x + fixture.w / 2, y: fixture.y + fixture.d / 2};
        const snapOffset = {
          x: Math.round(anchorNow.x / SNAP_X) * SNAP_X - anchorNow.x,
          y: Math.round(anchorNow.y / SNAP_Y) * SNAP_Y - anchorNow.y,
        };
        const fitsSnap = members.every(f => isFreeCenter(
          f, f.x + f.w / 2 + snapOffset.x, f.y + f.d / 2 + snapOffset.y, set,
        ));
        if (fitsSnap && (Math.abs(snapOffset.x) > 1e-6 || Math.abs(snapOffset.y) > 1e-6)) {
          for (const f of members) {
            placeFixtureRaw(f, f.x + f.w / 2 + snapOffset.x, f.y + f.d / 2 + snapOffset.y);
          }
        }
        const movedGroup = members.some(f => {
          const o = origins.get(f);
          return o && (Math.abs(f.x + f.w / 2 - o.x) > mmToUnitsX(5)
            || Math.abs(f.y + f.d / 2 - o.y) > mmToUnitsY(5));
        });
        if (movedGroup) pushHistory(historyBefore);
        publishFixtures();
        controls.update({message: movedGroup ? `已移动 ${members.length} 件。` : ''});
        setSelectionTint(true);
        requestDraw();
        return;
      }
      if (moved) {
        // 直接用拖动中显示的落点，保证"所见即所得"，不再二次计算。
        const target = landingTarget ?? predictLanding(fixture, lastValid);
        placeFixtureRaw(fixture, target.x, target.y);
        if (target.blocked) {
          controls.update({message: lastBlocker
            ? `会和「${lastBlocker.name}」重叠，已贴住停下。`
            : '已贴住障碍停下。'});
        } else {
          controls.update({message: ''});
        }
        setSelectionTint(true);
        // 位置真的变了才记一步撤销，回退到原位的拖动不占历史。
        const moved2 = Math.abs(fixture.x + fixture.w / 2 - origin.x) > mmToUnitsX(5)
          || Math.abs(fixture.y + fixture.d / 2 - origin.y) > mmToUnitsY(5);
        if (moved2) pushHistory(historyBefore);
        publishFixtures();
        requestDraw();
        // 落位后在提示条回显一次，避免"拖完不知道放哪了"。
        const placed = summarize(fixture);
        tip.textContent = `${fixture.name} 已落位 · 距左墙 ${placed.left.toFixed(2)} m · 距入口 ${placed.front.toFixed(2)} m`;
        tip.hidden = false;
        clearTimeout(tipTimer);
        tipTimer = setTimeout(() => { tip.hidden = true; }, 1800);
      }
      // 单击构件（未拖动）保持选中；取消选择交给"点空白"的相机分支。
      return;
    }
    if (drag?.id!==event.pointerId) return;
    if (!drag.moved && !previewComponent && edit.active) {
      selectFixture(null);
    } else if (!drag.moved && !previewComponent) {
      const rect=surface.getBoundingClientRect();
      const cursor=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
      const ray=new THREE.Raycaster();
      ray.setFromCamera(cursor,camera);
      const hit=ray.intersectObjects(picking.filter(item=>item.parent.visible),false)[0];
      tip.textContent=hit?.object.userData.info ?? '';
      tip.hidden=!hit;
    }
    endDrag(event);
  });
  function endDrag(event) {
    if (dragFixture?.id === event.pointerId) dragFixture = null;
    if (drag?.id!==event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) {
      saveSettings();
      requestDraw();
    }
  }
  // 快捷键：Ctrl/Cmd+Z 撤销，Shift+Z 或 Y 重做；方向键 5 cm、Shift 1 cm；Esc 取消；Delete 移出。
  let nudgeHistoryAt = 0;
  addEventListener('keydown', event => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName)) return;
    const meta = event.metaKey || event.ctrlKey;
    if (meta && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) controls.actions.redo();
      else controls.actions.undo();
      return;
    }
    if (meta && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      controls.actions.redo();
      return;
    }
    if (meta && event.key.toLowerCase() === 'd') {
      if (!edit.active || !edit.selected) return;
      event.preventDefault();
      controls.actions.duplicateFixture(edit.selected.id);
      return;
    }
    if (!meta && (event.key === 'f' || event.key === 'F') && edit.active && edit.selected) {
      event.preventDefault();
      controls.actions.focusFixture(edit.selected.id);
      return;
    }
    if (!edit.active || !edit.selected) return;
    const stepX = event.shiftKey ? NUDGE_FINE_X : NUDGE_X;
    const stepY = event.shiftKey ? NUDGE_FINE_Y : NUDGE_Y;
    const moves = {
      ArrowLeft: [-stepX, 0], ArrowRight: [stepX, 0],
      ArrowUp: [0, -stepY], ArrowDown: [0, stepY],
    };
    if (moves[event.key]) {
      event.preventDefault();
      const f = edit.selected;
      const [dx, dy] = moves[event.key];
      const now = performance.now();
      // 多选时整组微调，保持相对关系。
      if (selection.size > 1) {
        if (now - nudgeHistoryAt > 600) {
          pushHistory();
          nudgeHistoryAt = now;
        }
        const applied = moveGroupBy([...selection], dx, dy);
        if (!applied) {
          controls.update({message: '这个方向放不下整组。'});
          requestDraw();
          return;
        }
        setSelectionTint(true);
        publishFixtures();
        controls.update({selectedFixture: summarize(f), message: ''});
        requestDraw();
        return;
      }
      if (now - nudgeHistoryAt > 600) {
        pushHistory();
        nudgeHistoryAt = now;
      }
      const previous = {x: f.x + f.w / 2, y: f.y + f.d / 2};
      const ok = setFixtureCenter(f, previous.x + dx, previous.y + dy);
      if (!ok) {
        const blockedBy = lastBlocker;
        setFixtureCenter(f, previous.x, previous.y);
        setSelectionTint(true);
        controls.update({message: blockedBy
          ? `「${blockedBy.name}」挡住了这个方向。`
          : '已经贴到墙边，这个方向放不下。'});
        requestDraw();
        return;
      }
      controls.update({selectedFixture: summarize(f), message: ''});
      publishFixtures();
      requestDraw();
      return;
    }
    if (event.key === 'Escape') {
      // 拖动中先取消这次拖动（回到起点），再按一次才取消选择。
      if (dragFixture) {
        const {fixture, before: historyBefore, moved} = dragFixture;
        dragFixture = null;
        surface.style.cursor = '';
        setGridMode(edit.active ? 'idle' : 'off');
        hideLanding();
        hideGroupBox();
        drawGuides();
        tip.hidden = true;
        controls.update({dragMeasure: []});
        const saved = historyBefore.find(item => item.id === fixture.id);
        if (saved) placeFixtureRaw(fixture, saved.x + fixture.w / 2, saved.y + fixture.d / 2);
        setSelectionTint(true);
        publishFixtures(false);
        controls.update({message: moved ? '已取消这次拖动。' : ''});
        requestDraw();
        return;
      }
      selectFixture(null);
      return;
    }
    if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      const delta = event.key === '[' ? -1 : 1;
      const step = event.shiftKey ? 15 : 1;
      const f = edit.selected;
      controls.actions.setFixtureAngle(f.id, (Number(f.rot) || 0) + delta * step);
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      if (selection.size > 1) controls.actions.deleteSelection();
      else controls.actions.deleteFixture(edit.selected.id);
    }
  });
  surface.addEventListener('pointercancel',endDrag);
  surface.addEventListener('lostpointercapture',endDrag);
  function zoomBy(factor,fromWheel=false) {
    const ratio=host.clientWidth/host.clientHeight;
    const minimum=(previewComponent ? .08 : 2.8)/Math.min(ratio,1);
    span=THREE.MathUtils.clamp(span*factor,minimum,21);
    tip.hidden=true;
    if (fromWheel) {
      clearTimeout(wheelIdleTimer);
      wheelIdleTimer = setTimeout(() => {
        wheelIdleTimer = 0;
        saveSettings();
        requestDraw();
      },140);
    } else {
      saveSettings();
    }
    requestDraw();
  }
  controls.actions.zoom = factor => zoomBy(factor);
  surface.addEventListener('wheel',event=>{
    if (storePreview) return;
    event.preventDefault();
    zoomBy(Math.exp(event.deltaY*.001),true);
  },{passive:false});
  const baseRoles = new Map(Object.entries(finishRoles).filter(([, color]) => color)
    .map(([role, color]) => [color, role]));
  const finishMaterials = new Map();
  scene.traverse(item => {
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
  const presets = new Map(finishPresets.map(preset => [preset.style.id, preset]));
  function applyFinishPalette() {
    const materials = presets.get(controls.getSnapshot().palette)?.materials ?? {};
    const palette = Object.fromEntries(Object.entries(materials).filter(([role]) => finishRoles[role])
      .map(([role, config]) => [finishRoles[role], config.baseColor]));
    const roleColors = Object.fromEntries(Object.entries(materials).map(([role, config]) => [role, config.baseColor]));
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
  if (!previewComponent) {
    for (const entries of catalogMeshes.values()) {
      for (const {mesh} of entries) {
        const opaque = !mesh.material.transparent && !mesh.material.transmission;
        mesh.castShadow = opaque;
        mesh.receiveShadow = opaque && mesh.material.isMeshStandardMaterial;
      }
    }
  }
  let unmountCanvas;
  let disposed = false;
  mountModelCanvas({
    renderer, scene, camera, host, dpr: fullPixelRatio,
    renderFrame: renderModelFrame,
    redraw(advance) {
      if (disposed) return;
      advanceModelFrame = advance;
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
    clearTimeout(wheelIdleTimer);
    advanceModelFrame = undefined;
    unmountCanvas?.();
    enhancedRenderer?.dispose();
    environment?.dispose();
    renderer.dispose();
  });
}
