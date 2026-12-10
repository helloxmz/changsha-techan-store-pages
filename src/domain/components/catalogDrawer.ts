export function createCatalogDrawer({THREE, X, Z, scene, storeData, mesh, color, wood, worktopWood, shelfWood, doorGreen, islandDoorGreen, withCatalogFixture, drawChangshaWall, drawCatalogMachine, badge, displayShelves, upper, upperLabels, openDisplay, lowerHeight, lowerDoors, block, cabinetFinishRoles, signArt, setCoolerLogo, drawSignBoard, setSignBoardParts, previewComponent}) {
  // 使用门店模型提供的材质、场景和绘制函数。场地专属结构由门店绘制。
  function drawCatalogFixtures(fixtures) {
    for (const f of fixtures) {
      const {kind} = f;
      if (!kind || kind === 'tiered-island') continue;
      withCatalogFixture(f, () => drawCatalogFixture(f));
    }
  }

  function drawCatalogFixture(f) {
    const {id,name,info,x,y,w,d,kind,trayRows} = f;
    const detail = name + ' · ' + info;
    if (kind === 'changsha-wall') {
      drawChangshaWall(f,detail);
      return;
    }
    if (kind === 'vacuum' || kind === 'sealer') {
      drawCatalogMachine(f,detail);
      badge(kind === 'vacuum' ? '03 真空机' : '封罐机',x+w/2,y+d/2,f.height+.12);
      return;
    }
    if (kind === 'upper') {
      displayShelves(x,y,w,d,false,upper,detail,{columns:2,openBottom:openDisplay});
      badge(id,x+w/2,y+d/2,2.48,upperLabels);
      return;
    }
    if (kind === 'wall-display' || kind === 'slanted-display') {
      const left = f.side !== 'right';
      const bodyX = left ? x : x+4;
      block(bodyX,y,w-4,d,0,lowerHeight,wood,scene,detail);
      lowerDoors(x,y,w,d,left,detail);
      const slanted = kind==='slanted-display';
      const columns = slanted ? 5 : 2;
      displayShelves(x,y,w,d,left,scene,detail,{slanted,columns,grid:f.grid});
      badge(id,x+w/2,y+d/2,2.31);
      return;
    }
    if (kind === 'drip-tray') {
      block(x,y,w,d,.23,f.height,'#86938c',scene,detail);
      return;
    }
    if (kind === 'table') {
      block(x,y,w,d,f.height-.045,.045,'#c5a777',scene,detail);
      block(x+w*.34,y+d*.40,w*.32,d*.20,0,f.height-.045,'#6f5a48',scene,detail);
      return;
    }
    const h = f.height ?? .84;
    if (kind==='cooler') {
      const coolerInfo = detail;
      const steel = '#aeb7b9';
      const coolerBase = block(x,y,w,d,0,.54,doorGreen,scene,coolerInfo);
      cabinetFinishRoles.set(coolerBase.material, "coolerBase");
      const coolerLabel = document.createElement('canvas');
      coolerLabel.width = 960;
      coolerLabel.height = 240;
      const labelArt = coolerLabel.getContext('2d');
      labelArt.textBaseline = 'middle';
      labelArt.textAlign = 'left';
      labelArt.font = signArt.font.replace('308px','148px');
      labelArt.fillStyle = '#efe5d5';
      const coolerTitle = '常德酱板鸭';
      const coolerTitleWidth = labelArt.measureText(coolerTitle).width;
      const coolerTitleLeft = (coolerLabel.width-coolerTitleWidth)/2;
      labelArt.fillText(coolerTitle,coolerTitleLeft,132);
      const labelMap = new THREE.CanvasTexture(coolerLabel);
      labelMap.colorSpace = THREE.SRGBColorSpace;
      setCoolerLogo((logoCanvas,left,top,width,height) => {
        const logoHeight = 66;
        const logoWidth = logoHeight*width/height;
        labelArt.drawImage(logoCanvas,left,top,width,height,coolerTitleLeft-logoWidth-12,18,logoWidth,logoHeight);
        labelMap.needsUpdate = true;
      });
      const label = mesh(new THREE.PlaneGeometry(1.32,.33),
        new THREE.MeshBasicMaterial({map:labelMap,transparent:true,alphaTest:.05}),
        scene,coolerInfo+' 正面标识 · 酱妹陀 Logo、常德酱板鸭。');
      label.position.set(X(x+w/2),.32,Z(y+d)+.002);

      block(x,y,w,d,.54,.027,steel,scene,coolerInfo);
      block(x+12,y+14,w-24,d-28,.570,.012,'#d1d6d2',scene,coolerInfo);
      for (let slot=0; slot<5; slot++) {
        block(x+20,y+d,w-40,.8,.061+slot*.025,.006,'#22322b',scene,coolerInfo);
      }

      const x0 = X(x+2), x1 = X(x+w-2);
      const z0 = Z(y+8), z1 = Z(y+d-3), zShoulder = Z(y+d*.75);
      const backLeft = [x0,.86,z0], backRight = [x1,.86,z0];
      const shoulderLeft = [x0,.86,zShoulder], shoulderRight = [x1,.86,zShoulder];
      const frontLeft = [x0,.57,z1], frontRight = [x1,.57,z1];
      const baseLeft = [x0,.567,z0], baseRight = [x1,.567,z0];
      const glass = new THREE.MeshPhysicalMaterial({
        color: '#f1faf8', transmission: .96, roughness: .08,
        ior: 1.5, thickness: .006, side: THREE.DoubleSide
      });
      glass.userData.finishRole = 'coolerGlass';
      for (const [a,b,c,d] of [
        [backLeft,backRight,shoulderRight,shoulderLeft],
        [shoulderLeft,shoulderRight,frontRight,frontLeft],
        [baseLeft,backLeft,shoulderLeft,frontLeft],
        [baseRight,backRight,shoulderRight,frontRight],
        [baseLeft,baseRight,backRight,backLeft],
      ]) {
        const pane = new THREE.BufferGeometry();
        pane.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
        pane.computeVertexNormals();
        mesh(pane,glass,scene,coolerInfo);
      }
      const trimMaterial = new THREE.MeshStandardMaterial({color:steel,metalness:.5,roughness:.32});
      const edges = [
        [backLeft,backRight],[shoulderLeft,shoulderRight],[frontLeft,frontRight],
        [baseLeft,backLeft],[baseRight,backRight],[backLeft,shoulderLeft],
        [backRight,shoulderRight],[shoulderLeft,frontLeft],[shoulderRight,frontRight],
      ];
      for (const [a,b] of edges) {
        const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
        const axis = end.clone().sub(start);
        const trim = mesh(new THREE.CylinderGeometry(.009,.009,axis.length(),8),trimMaterial,scene,coolerInfo);
        trim.position.copy(start).lerp(end,.5);
        trim.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
      }
      const trayMaterial = new THREE.MeshStandardMaterial({color:'#9fa6a5',metalness:.45,roughness:.30});
      for (let index=0; index<3; index++) {
        const tray = mesh(new THREE.BoxGeometry(w/storeData.scale.x*.27,.022,d/storeData.scale.y*.53),trayMaterial,scene,coolerInfo);
        tray.position.set(X(x+w*(index+.5)/3),.59,Z(y+d*.52));
      }
      badge('02 冷柜',x+w/2,y+d/2,h+.13);
      return;
    }
    if (kind==='bench') {
      const seatThickness = .055;
      block(x,y,w,d,h-seatThickness,seatThickness,worktopWood,scene,detail);
      const legWidth = 10;
      for (const at of [.1,.5,.9]) {
        block(x+w*.22,y+d*at-legWidth/2,w*.56,legWidth,0,h-seatThickness,wood,scene,detail);
      }
      badge(id,x+w/2,y+d/2,h+.16);
      return;
    }
    if (kind === 'shop-sign') {
      // 招牌板：文字取自门店 shopTitle，位置/尺寸取自 fixture。
      const parts = drawSignBoard(f, scene);
      setSignBoardParts?.(parts, f);
      return;
    }
    if (kind === 'gift-box') {
      // 礼品盒：盒体 + 盒盖两道，尺寸由 fixture 决定，可单独摆放。
      const boxBase = Number(f.baseElevation) || 0;
      const boxHeight = Number(f.height) || .14;
      const boxInfo = name + ' · 柜顶礼品盒';
      block(x,y,w,d,boxBase,boxHeight,'#b85d55',scene,boxInfo);
      block(x-1,y-1,w+2,d+2,boxBase+boxHeight,.027,'#a44941',scene,boxInfo);
      return;
    }
    const rack = kind === 'rack';
    if (rack) {
      const sideThickness = 6;
      const backPanel = block(x+w-9,y,9,d,0,h,wood,scene,detail);
      cabinetFinishRoles.set(backPanel.material, "curedMeatBack");
      for (const end of [y,y+d-sideThickness]) {
        block(x,end,w,sideThickness,0,h,wood,scene,detail);
      }
      block(x,y,w,d,h-.045,.045,worktopWood,scene,detail);
      for (const level of [.65,1.22,1.79]) {
        const rod = mesh(new THREE.CylinderGeometry(.022,.022,(d-2*sideThickness)/storeData.scale.y,16),
          color(shelfWood),scene,detail+' · 木挂杆');
        cabinetFinishRoles.set(rod.material, "curedMeatRod");
        rod.rotation.x = Math.PI/2;
        rod.position.set(X(x+w*.36),level,Z(y+d/2));
      }
      // 柜顶礼品盒已抽成独立组件（kind: 'gift-box'），由 fixtures 摆放，不再画在这里。
    } else {
      const wallBase = kind==='wall-base';
      const doubleSidedDoors = kind==='double-sided';
      const frontInset = wallBase || doubleSidedDoors ? 4 : 0;
      const rearInset = doubleSidedDoors ? 4 : 0;
      block(x+frontInset,y,w-frontInset-rearInset,d,0,h-.05,wood,scene,detail);
      if (wallBase) lowerDoors(x,y,w,d,false,detail);
      if (doubleSidedDoors) lowerDoors(x,y,w,d,null,detail,islandDoorGreen);
      const worktop = block(x,y,w,d,h-.05,.05,worktopWood,scene,detail);
      if (doubleSidedDoors) cabinetFinishRoles.set(worktop.material, "islandTop");
      if (!previewComponent && trayRows > 0) {
        const rows = trayRows;
        const trayProfile = [[0,0],[.137,0],[.15,.05],[.144,.05],[.132,.008],[0,.008]];
        const trayGeometry = new THREE.LatheGeometry(
          trayProfile.map(([radius,height])=>new THREE.Vector2(radius,height)),32);
        const trayMaterial = color('#a89475');
        const trayDetail = detail+' · 展示盘，盘沿高出台面 0.05 m';
        for (const col of [.26,.74]) for (let row=0; row<rows; row++) {
          const tray = mesh(trayGeometry,trayMaterial,scene,trayDetail);
          tray.position.set(X(x+w*col),h,Z(y+d*(row+.6)/(rows+.2)));
        }
      }
    }
    badge(id==='03-vacuum' ? '03' : id,x+w/2,y+d/2,h+.16);
  }
  return drawCatalogFixtures;
}
