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
  ao.radius.value = .24;
  ao.scale.value = 1.2;
  ao.resolutionScale = .5;

  const scenePass = pass(scene, camera);
  scenePass.contextNode = builtinAOContext(ao.getTextureNode().sample(screenUV).r);
  const sceneColor = scenePass.getTextureNode('output');
  const renderPipeline = new THREE.RenderPipeline(renderer);
  renderPipeline.outputNode = sceneColor.add(bloom(sceneColor, .08, .25, 1));

  return {
    render: () => renderPipeline.render(),
    dispose() {
      renderPipeline.dispose();
      ao.dispose();
    },
  };
}
