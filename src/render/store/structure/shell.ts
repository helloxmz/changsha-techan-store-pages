import {planFrame} from '../editor/layoutMath';

// 门店外壳：地坪、墙基、天花、墙面（米白稻草漆）、右侧挂袋、商品吊牌、轨道射灯、店内总高标注。
// 尺寸、标高与排布全部取自 storeData（footprint / roomHeight / cabinets / signs / tracks），
// 不含交互，生命周期交给 <StructureView> 或调用方。
export function createShell({
  THREE, scene, storeData, X, Z, mesh, block, color, slab, badge,
  picking, renderer, previewComponent, doorGreen, controls,
  storageFront, storageWallHeight,
}) {
  // 墙线与原点由 footprint 推导，模块内不再出现具体门店的坐标。
  const {WALL: bounds, ORIGIN} = planFrame(storeData);
  const {base: lowerHeight, upper: upperHeight} = storeData.cabinets;

  slab(storeData.footprint,[], -.13,.13,'#e8e2d3').receiveShadow = true;
  const {x:entryX,y:entryY,w:entryWidth,d:entryDepth} = storeData.storefront;
  block(entryX,entryY,entryWidth,entryDepth,-.09,.08,'#c4c7b8');
  // 轮廓约定：前 4 点是矩形，第 5、6 点（step / streetLeft）是可选的 L 形缺口。
  // 矩形门店没有后两点时退化为 frontLeft，避免对 undefined 取下标。
  const [rearLeft, rearRight, frontRight, frontLeft] = storeData.footprint;
  const step = storeData.footprint[4] ?? frontLeft;
  const streetLeft = storeData.footprint[5] ?? frontLeft;
  const interiorWidth = rearRight[0]-rearLeft[0];
  const rightWallDepth = frontRight[1]-rearRight[1];
  const leftWallDepth = streetLeft[1]-rearLeft[1];
  const walls = [
  [rearLeft[0]-10,rearLeft[1],10,leftWallDepth],
  [rearRight[0],rearRight[1],10,rightWallDepth],
  [rearLeft[0],rearLeft[1]-10,interiorWidth,10],
  [streetLeft[0],streetLeft[1],step[0]-streetLeft[0],9],
  ];
  for (const wall of walls) block(...(wall as [number, number, number, number]), 0, .32, '#efe5d5');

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
  // 右墙挂袋阵列是门店专属陈列：位置、行列、间距全部来自 layout.wallDisplay，
  // 没有配置就不画（不再把当前门店的坐标写死在代码里）。
  const display = storeData.wallDisplay;
  if (display) {
    const rows = display.rows;
    const cols = display.cols;
    const cabinetTop = lowerHeight + upperHeight;
    const shelfGeometry = new THREE.BoxGeometry(display.shelfWidth / storeData.scale.x, .009, display.shelfDepth / storeData.scale.y);
    const bodyGeometry = new THREE.BoxGeometry(.026, .176, .143);
    const faceGeometry = new THREE.PlaneGeometry(.143, .176);
    const hookGeometry = new THREE.BoxGeometry(.046, .009, .009);
    const shelfInstances = new THREE.InstancedMesh(shelfGeometry, color('#514637'), rows);
    const bagBodies = new THREE.InstancedMesh(bodyGeometry, pouchBody, rows * cols);
    const bagFaces = new THREE.InstancedMesh(faceGeometry, pouchFace, rows * cols);
    const bagHooks = new THREE.InstancedMesh(hookGeometry, hookMetal, rows * cols);
    const instanceTransform = new THREE.Object3D();
    for (const item of [shelfInstances, bagBodies, bagFaces, bagHooks]) {
      item.userData.info = tofuInfo;
      rightWall.add(item);
      picking.push(item);
    }
    let shelfIndex = 0;
    let bagIndex = 0;
    for (let row = 0; row < rows; row++) {
      const top = cabinetTop - row * display.rowPitch;
      instanceTransform.position.set(X(display.shelfX), top - .013 + .009 / 2, Z(display.shelfCenterY));
      instanceTransform.rotation.set(0, 0, 0);
      instanceTransform.updateMatrix();
      shelfInstances.setMatrixAt(shelfIndex++, instanceTransform.matrix);
      for (let col = 0; col < cols; col++) {
        const z = Z(display.colStart + col * display.colPitch);
        const bagX = X(display.wallX) - .046;
        const bagY = top - .11;
        instanceTransform.position.set(bagX, bagY, z);
        instanceTransform.rotation.set(0, 0, 0);
        instanceTransform.updateMatrix();
        bagBodies.setMatrixAt(bagIndex, instanceTransform.matrix);
        instanceTransform.position.set(bagX - .0135, bagY, z);
        instanceTransform.rotation.set(0, -Math.PI / 2, 0);
        instanceTransform.updateMatrix();
        bagFaces.setMatrixAt(bagIndex, instanceTransform.matrix);
        instanceTransform.position.set(X(display.wallX) - .023, top - .011, z);
        instanceTransform.rotation.set(0, 0, 0);
        instanceTransform.updateMatrix();
        bagHooks.setMatrixAt(bagIndex, instanceTransform.matrix);
        bagIndex++;
      }
    }
    for (const item of [shelfInstances, bagBodies, bagFaces, bagHooks]) {
      item.instanceMatrix.needsUpdate = true;
      item.computeBoundingSphere();
    }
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
  for (const y of storeData.tracks.rods ?? []) {
    const rod = mesh(new THREE.CylinderGeometry(.009,.009,trackDrop,12),
      color(trackFinish),trackLights,trackInfo);
    rod.position.set(X(x),(roomHeight+trackHeight)/2,Z(y));
  }
  for (let index=0; index<count; index++) {
    const y = firstLamp + index*pitch;
    const leftTrack = x < (bounds.left + bounds.right) / 2;
    const washList = (leftTrack ? storeData.tracks.wash?.left : storeData.tracks.wash?.right) ?? [];
    const washWall = washList.includes(index);
    const aimRig = storeData.tracks.aim ?? {};
    const aimX = washWall ? (leftTrack ? bounds.left : bounds.right)
      : index % 2 === 0 ? (leftTrack ? aimRig.nearLeft : aimRig.nearRight) : (bounds.left + bounds.right) / 2;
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

  return {
    roomHeight, ceiling, leftWall, rightWall, productSigns, trackLights, heightGuide,
  };
}
