// 临街招牌：门头两侧墙垛 + 招牌板 + 文字画布。
// 板尺寸、安装标高与墙垛位置取自 layout.sign，文字取自 layout.shopTitle。
export function createShopSign({THREE, scene, storeData, X, Z, block, mesh}) {
  const spec = storeData.sign ?? {};
  const pillarColor = spec.pillarColor ?? '#efe5d5';
  // 门头墙垛位置来自 layout.sign.pillars（[x, y, w, d, 高]），不再内置具体门店坐标。
  const pillars = spec.pillars ?? [];
  const entryWallInfo = spec.pillarInfo ?? '门头两侧米白墙垛，墙垛宽度暂按模型示意。';
  for (const [px, py, pw, pd, ph] of pillars) block(px, py, pw, pd, 0, ph, pillarColor, scene, entryWallInfo);

  const signWidth = spec.width ?? 3.80;
  const signHeight = spec.height ?? 1.50;
  const signBottom = spec.bottom ?? 3.15;
  const signCenter = spec.center ?? 627;
  const signPlanWidth = signWidth*(spec.planScale ?? 968/3.8);
  const signInfo = '临街招牌 · 门头上方居中，招牌横长 3.80 m、竖高 1.50 m，「长沙特产」单字字形高 1.00 m，四字字宽合计 2.50 m，相邻字距 0.12 m。安装标高为示意。';
  block(signCenter-signPlanWidth/2,spec.boardPlanY ?? 2177,signPlanWidth,spec.boardPlanDepth ?? 21,signBottom,signHeight,spec.boardColor ?? '#193b30',scene,signInfo);
  const signCanvas = document.createElement('canvas');
  const signPixelsPerMeter = 512;
  signCanvas.width = Math.round(signWidth*signPixelsPerMeter);
  signCanvas.height = Math.round(signHeight*signPixelsPerMeter);
  const signArt = signCanvas.getContext('2d');
  signArt.fillStyle = spec.boardColor ?? '#193b30';
  signArt.fillRect(0,0,signCanvas.width,signCanvas.height);
  signArt.strokeStyle = spec.borderColor ?? '#ad946c';
  signArt.lineWidth = 3;
  const borderInset = 25;
  signArt.strokeRect(borderInset,borderInset,signCanvas.width-2*borderInset,signCanvas.height-2*borderInset);
  signArt.textBaseline = 'middle';
  signArt.textAlign = 'left';
  const shopTitle = storeData.shopTitle ?? {};
  signArt.fillStyle = shopTitle.color ?? '#efe5d5';
  signArt.font = '700 308px "Songti SC", "Noto Serif CJK SC", "SimSun", serif';
  const titleCharacters = Array.from(String(shopTitle.text ?? '长沙特产'), character => {
    const metrics = signArt.measureText(character);
    return {character,left:metrics.actualBoundingBoxLeft,
      width:metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
      ascent:metrics.actualBoundingBoxAscent,descent:metrics.actualBoundingBoxDescent};
  });
  const titleGlyphWidth = (shopTitle.glyphWidth ?? 2.50)*signPixelsPerMeter;
  const titleGap = (shopTitle.gap ?? .12)*signPixelsPerMeter;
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
  signFace.position.set(X(signCenter),signBottom+signHeight/2,Z(spec.facePlanY ?? 2198)+.003);
  // 品牌 logo 由场景在加载后画到同一块画布上，故一并交出上下文。
  return {signFace, signWidth, signHeight, signBottom, signCenter,
    signArt, signTexture, signPixelsPerMeter, titleStart};
}
