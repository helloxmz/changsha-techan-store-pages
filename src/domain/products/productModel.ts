import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createProductModel(THREE, product) {
  const model = new THREE.Group();

  function add(geometry, color, y, roughness = .62) {
    const material = new THREE.MeshStandardMaterial({color, roughness});
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    model.add(mesh);
    return mesh;
  }

  function box(width: number, height: number, depth: number, radius: number, color: string, y: number, roughness?: number) {
    return add(new RoundedBoxGeometry(width, height, depth, 3, radius), color, y, roughness);
  }

  function label(width, height, y, z, background, showBrand = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = Math.round(512 * height / width);
    const context = canvas.getContext('2d');
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#f7e9ce';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    if (showBrand) {
      context.font = '28px system-ui, sans-serif';
      context.fillText('长沙特产', 256, canvas.height * .23);
    }
    context.font = 'bold 56px system-ui, sans-serif';
    context.fillText(product.name, 256, canvas.height * (showBrand ? .59 : .5), 470);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const face = add(new THREE.PlaneGeometry(width, height), '#ffffff', y);
    face.material.map = texture;
    face.position.z = z;
  }

  switch (product.id) {
    case 'bagged-stinky-tofu':
      box(1.1, 1.48, .24, .11, '#302923', .74, .44);
      box(1.1, .09, .08, .025, '#47382b', 1.47);
      box(1.1, .09, .08, .025, '#47382b', .05);
      label(.89, .91, .76, .122, '#963a30');
      break;
    case 'packaged-sauce-duck':
      box(1.48, 1.15, .32, .10, '#7a3028', .575, .48);
      box(1.49, .085, .13, .024, '#a94a37', 1.12);
      box(1.49, .085, .13, .024, '#a94a37', .04);
      label(1.19, .72, .58, .162, '#62382a');
      break;
    case 'chili-sauce':
      add(new THREE.CylinderGeometry(.45, .45, 1.02, 48), '#913b26', .51, .35);
      add(new THREE.CylinderGeometry(.39, .45, .14, 48), '#913b26', 1.09, .35);
      add(new THREE.CylinderGeometry(.40, .40, .16, 48), '#384d36', 1.23, .53);
      label(.50, .32, .56, .456, '#672b24', false);
      break;
    case 'fruit-wine-gift':
      box(1.20, 1.53, .54, .045, '#46583d', .765);
      box(1.21, .11, .55, .028, '#35472f', 1.48);
      label(.98, .74, .80, .272, '#3d5035');
      break;
  }

  return model;
}
