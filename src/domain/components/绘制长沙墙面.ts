export function createWallDrawer({THREE, X, Z, scene, storeData, mesh, color}) {
  const wallDisplayLogos = [];
  const changshaWallPanels = [
    [231,24,306,102,'#bf7061','湘江晚风'],
    [697,15,285,111,'#ba6658','长沙有味'],
    [80,140,206,117,'#b86557','街巷烟火'],
    [300,140,398,205,'#c77968'],
    [712,140,418,205,'#c27363'],
    [34,271,145,202,'#bf7061','坡子街'],
    [194,359,291,205,'#cb7f6d'],
    [499,359,360,205,'#be6e5f'],
    [873,359,204,205,'#c77a69','太平街'],
    [295,578,192,119,'#bb685a','香辣入味'],
    [501,578,229,160,'#cb7f6d','一城好味'],
    [744,578,210,98,'#b9685b','有空来坐'],
  ];

  function drawChangshaWall(f, detail) {
    const group = new THREE.Group();
    group.position.set(X(f.x), f.mountCenter ?? 1.47, Z(f.y));
    group.rotation.y = f.yaw ?? Math.PI/2;
    group.scale.set(f.d/storeData.scale.y/1.83, f.height/1.34, f.w/storeData.scale.x/.10);
    scene.add(group);

    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 760;
    const art = canvas.getContext('2d');
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    function paint(style) {
      art.clearRect(0,0,canvas.width,canvas.height);
      art.fillStyle = '#27352e';
      art.font = '700 31px "PingFang SC", "Microsoft YaHei", sans-serif';
      art.textBaseline = 'top';
      const panelMask = new Path2D();
      const panels = changshaWallPanels as [number, number, number, number, string, string][];
      for (const [x, y, width, height, shade, caption] of panels) {
        art.fillStyle = '#46312c55';
        art.fillRect(x+5,y+5,width,height);
        art.fillStyle = style.body ?? shade;
        art.fillRect(x,y,width,height);
        panelMask.rect(x,y,width,height);
        if (caption) {
          art.fillStyle = style.accent ?? '#44312b';
          const lowerPanel = y>=359;
          art.fillText(caption,x+12,lowerPanel ? y+height-42 : y+13,width-24);
        }
      }
      art.save();
      art.clip(panelMask);
      art.fillStyle = style.accent ?? '#242d26';
      art.font = '700 510px "Kaiti SC", "STKaiti", KaiTi, serif';
      art.textAlign = 'center';
      art.textBaseline = 'middle';
      art.translate(610,376);
      art.rotate(-.095);
      art.fillText('长沙',0,0,950);
      art.restore();
      map.needsUpdate = true;
    }
    const panelMaterial = new THREE.MeshStandardMaterial({map,transparent:true,alphaTest:.09,roughness:.89});
    panelMaterial.userData.paintCatalogStyle = paint;
    mesh(new THREE.PlaneGeometry(1.72,1.72*760/1200),panelMaterial,group,detail);
    paint(f.style ?? {});

    const logoMap = new THREE.Texture();
    logoMap.colorSpace = THREE.SRGBColorSpace;
    const logo = mesh(new THREE.PlaneGeometry(1,.22),
      new THREE.MeshStandardMaterial({map:logoMap,transparent:true,alphaTest:.09}),group,detail+' · 酱妹陀 Logo');
    logo.position.set((36-600)*1.72/1200,(380+42)*1.72/1200,0);
    logo.scale.x = .18;
    wallDisplayLogos.push((image,left,top,width,height) => {
      logoMap.image = image;
      logoMap.offset.set(left/image.width,1-(top+height)/image.height);
      logoMap.repeat.set(width/image.width,height/image.height);
      logoMap.needsUpdate = true;
      logo.scale.x = .22*width/height;
    });

    const box = new THREE.Group();
    box.position.set(-212/268,-.43,0);
    group.add(box);
    const packageInfo = detail+' · 墙挂包装盒';
    mesh(new THREE.BoxGeometry(.34,.235,.09),color('#b85d55'),box,packageInfo).position.set(0,-.0125,.049);
    mesh(new THREE.BoxGeometry(.35,.025,.098),color('#a44941'),box,packageInfo).position.set(0,.1175,.049);
    mesh(new THREE.BoxGeometry(.022,.045,.036),color('#8f7551'),box,packageInfo).position.set(0,.145,.022);
    mesh(new THREE.BoxGeometry(.16,.006,.002),color('#c5a36f'),box,packageInfo).position.set(0,.008,.095);
  }
  return {drawChangshaWall, wallDisplayLogos};
}
