// 临街招牌板：一块门头上方的招牌 + 画布贴图（门店名 + 边框）。
//
// 抽成组件的理由：它原先属于「门店结构」，位置和尺寸只能改 layout.sign，
// 在编辑器里既看不见也动不了。现在它是一个普通构件（kind: 'shop-sign'），
// 可以在组件库里找到、在 3D 里拖动缩放。
//
// 尺寸来自 fixture（w/d 平面、baseElevation + height 竖向），
// 文字与配色仍来自门店级数据（layout.shopTitle / layout.sign），
// 所以同一块招牌放到别的门店会自动换成那家店的店名。
export function createShopSignBoard({THREE, mesh, block, X, Z, storeData}) {
  const spec = storeData.sign ?? {};
  const shopTitle = storeData.shopTitle ?? {};
  return function drawSignBoard(fixture, parent) {
    const base = Number(fixture.baseElevation) || 0;
    const height = Number(fixture.height) || 1.5;
    const boardInfo = '临街招牌 · 门头上方居中，可拖动与缩放；文字取自门店招牌设置。';
    block(fixture.x, fixture.y, fixture.w, fixture.d, base, height,
      spec.boardColor ?? '#193b30', parent, boardInfo);

    // 画布按"每米 512 px"铺，字体用宋体，字距按门店设置缩放。
    const pixelsPerMeter = 512;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((fixture.w / storeData.scale.x) * pixelsPerMeter);
    canvas.height = Math.round(height * pixelsPerMeter);
    const art = canvas.getContext('2d');
    art.fillStyle = spec.boardColor ?? '#193b30';
    art.fillRect(0, 0, canvas.width, canvas.height);
    art.strokeStyle = spec.borderColor ?? '#ad946c';
    art.lineWidth = 3;
    const inset = 25;
    art.strokeRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset);
    art.textBaseline = 'middle';
    art.textAlign = 'left';
    art.fillStyle = shopTitle.color ?? '#efe5d5';
    art.font = '700 308px "Songti SC", "Noto Serif CJK SC", "SimSun", serif';

    const characters = Array.from(String(shopTitle.text ?? '长沙特产'), character => {
      const metrics = art.measureText(character);
      return {
        character,
        left: metrics.actualBoundingBoxLeft,
        width: metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight,
        ascent: metrics.actualBoundingBoxAscent,
        descent: metrics.actualBoundingBoxDescent,
      };
    });
    const glyphWidth = (shopTitle.glyphWidth ?? 2.5) * pixelsPerMeter;
    const gap = (shopTitle.gap ?? 0.12) * pixelsPerMeter;
    const inkWidth = characters.reduce((total, item) => total + item.width, 0);
    const titleScale = inkWidth > 0 ? glyphWidth / inkWidth : 1;
    const titleWidth = glyphWidth + gap * (characters.length - 1);
    const titleStart = (canvas.width - titleWidth) / 2;
    let cursor = titleStart;
    for (const {character, left, width, ascent, descent} of characters) {
      const heightScale = pixelsPerMeter / (ascent + descent);
      art.save();
      art.translate(cursor, canvas.height / 2 + 0.07 * pixelsPerMeter + (ascent - descent) * heightScale / 2);
      art.scale(titleScale, heightScale);
      art.fillText(character, left, 0);
      art.restore();
      cursor += width * titleScale + gap;
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const face = mesh(new THREE.PlaneGeometry(fixture.w / storeData.scale.x, height),
      new THREE.MeshBasicMaterial({map: texture}), parent, boardInfo);
    face.position.set(X(fixture.x + fixture.w / 2), base + height / 2,
      Z(fixture.y + fixture.d) + 0.003);
    return {art, texture, pixelsPerMeter, titleStart, canvas};
  };
}
