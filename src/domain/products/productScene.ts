import {THREE} from '../../render/browserEntry';
import {createProductModel} from './productModel';

export function createProductScene(product) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ebe9df');
  scene.add(new THREE.HemisphereLight('#fff4de', '#a6ad9c', 2.3));
  const key = new THREE.DirectionalLight('#fff4de', 2.2);
  key.position.set(3, 5, 4);
  scene.add(key);
  const model = createProductModel(THREE, product);
  scene.add(model);

  const camera = new THREE.PerspectiveCamera(34, 1, .1, 30);
  camera.position.set(2.1, 1.65, 3.15);
  camera.lookAt(0, .72, 0);
  return {
    scene,
    camera,
    dispose() {
      model.traverse(object => {
        object.geometry?.dispose();
        object.material?.map?.dispose();
        object.material?.dispose();
      });
    },
  };
}
