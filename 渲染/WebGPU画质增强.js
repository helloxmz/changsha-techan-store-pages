import * as THREE from 'three/webgpu';
import {builtinAOContext, mrt, normalView, pass, screenUV} from 'three/tsl';
import {ao as createAO} from 'three/addons/tsl/display/GTAONode.js';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export function enableEnvironment(renderer, scene) {
  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(room, .06);
  room.dispose();
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = .45;
  return environment;
}

export function createEnhancedRenderer(renderer, scene, camera) {
  const prePass = pass(scene, camera, {samples:0});
  prePass.setMRT(mrt({output:normalView}));
  const ao = createAO(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera);
  ao.radius.value = .20;
  ao.scale.value = 1.1;
  ao.samples.value = 24;
  ao.resolutionScale = .5;

  const scenePass = pass(scene, camera);
  scenePass.contextNode = builtinAOContext(ao.getTextureNode().sample(screenUV).r);
  const sceneColor = scenePass.getTextureNode('output');
  const renderPipeline = new THREE.RenderPipeline(renderer);
  const glow = bloom(sceneColor, .06, .25, 1.10);
  renderPipeline.outputNode = sceneColor.add(glow);

  return {
    render: () => renderPipeline.render(),
    dispose() {
      renderPipeline.dispose();
      glow.dispose();
      ao.dispose();
      prePass.dispose();
      scenePass.dispose();
    },
  };
}
