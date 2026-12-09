// 小仓库：地坪、三面墙、顶部横杆与布帘。尺寸取自 fixture('storage')，
// 墙高与布帘高取自 layout.storage，缺省回退到原值。
export function createStorage({THREE, scene, storeData, X, Z, block, mesh, color, fixture}) {
  const storage = fixture('storage');
  if (!storage) return null;
  const {x: storageX, y: storageY, w: storageWidth, d: storageDepth} = storage;
  const partitionThickness = storeData.partitionThickness;
  const partitionX = storageX + storageWidth;
  const storageFront = storageY + storageDepth;
  const spec = storeData.storage ?? {};
  const floorColor = spec.floorColor ?? '#ddd0b7';
  const wallColor = spec.wallColor ?? '#e5d5bb';

  block(storageX,storageY,storageWidth,storageDepth,0,.012,floorColor);

  const storageWallHeight = spec.wallHeight ?? 2.40;
  const storageWallColor = wallColor;
  const storageInfo = '小仓库 · 2.00 × 1.50 m。剖切图墙高暂按 2.40 m 示意。';
  for (const wall of [[storageX-10,storageY,10,storageDepth],[storageX,storageY-10,storageWidth+partitionThickness,10]]) {
    block(...wall,.32,storageWallHeight-.32,storageWallColor,scene,storageInfo);
  }
  block(partitionX,storageY,partitionThickness,storageDepth,0,storageWallHeight,storageWallColor,scene,storageInfo);
  const curtainInfo = '小仓库 · 朝收银台一侧为整幅灰松绿布帘。';
  const curtainHeight = spec.curtainHeight ?? 2.28;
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
  return {storageX, storageY, storageWidth, storageDepth, partitionX, storageFront,
    storageWallHeight, curtainPanel};
}
