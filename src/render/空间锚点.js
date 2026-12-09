import * as THREE from 'three/webgpu';
import {cameraFar, cameraNear, positionView, vec3} from 'three/tsl';

function createDepthMaterial(renderer) {
  if (!renderer.isWebGPURenderer) {
    return new THREE.MeshDepthMaterial({depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide});
  }
  const material = new THREE.MeshBasicNodeMaterial({side: THREE.DoubleSide, toneMapped: false, fog: false});
  // Orthographic view-space depth is linear. Map the near plane to white.
  material.colorNode = vec3(cameraFar.add(positionView.z).div(cameraFar.sub(cameraNear)).clamp());
  return material;
}

function readPng(canvas) {
  const url = canvas.toDataURL('image/png');
  if (!url.startsWith('data:image/png;base64,')) throw new Error('无法读取导出画布。');
  return url;
}

export function captureSpatialAnchors({renderer, scene, camera, redraw}) {
  redraw();
  const color = readPng(renderer.domElement);
  const depthCamera = camera.clone();
  depthCamera.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);

  const ignored = [];
  const point = new THREE.Vector3();
  let nearest = Infinity;
  let farthest = -Infinity;
  const background = scene.background;
  const override = scene.overrideMaterial;
  const toneMapping = renderer.toneMapping;
  const colorSpace = renderer.outputColorSpace;
  const shadows = renderer.shadowMap.enabled;
  const material = createDepthMaterial(renderer);

  try {
    scene.traverseVisible(object => {
      if (object.isSprite || object.isLine || object.isPoints
          || (object.isMesh && (object.material.transparent || object.material.transmission > 0))) {
        ignored.push(object);
        object.visible = false;
        return;
      }
      if (!object.isMesh) return;
      // Instanced meshes include every instance in their own bounding box.
      const source = object.isInstancedMesh ? object : object.geometry;
      if (!source.boundingBox) source.computeBoundingBox();
      const {min, max} = source.boundingBox;
      if (source.boundingBox.isEmpty()) return;
      for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
          for (const z of [min.z, max.z]) {
            point.set(x, y, z).applyMatrix4(object.matrixWorld).applyMatrix4(depthCamera.matrixWorldInverse);
            nearest = Math.min(nearest, -point.z);
            farthest = Math.max(farthest, -point.z);
          }
        }
      }
    });

    if (!Number.isFinite(nearest)) throw new Error('当前视角没有可导出的实体。');
    depthCamera.near = Math.max(camera.near, nearest - .02);
    depthCamera.far = Math.min(camera.far, farthest + .02);
    if (depthCamera.far <= depthCamera.near) throw new Error('当前视角没有有效的深度范围。');
    depthCamera.updateProjectionMatrix();

    scene.background = new THREE.Color(0);
    scene.overrideMaterial = material;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.render(scene, depthCamera);
    return {color, depth: readPng(renderer.domElement)};
  } finally {
    renderer.shadowMap.enabled = shadows;
    renderer.outputColorSpace = colorSpace;
    renderer.toneMapping = toneMapping;
    scene.overrideMaterial = override;
    scene.background = background;
    for (const object of ignored) object.visible = true;
    material.dispose();
    redraw();
  }
}
