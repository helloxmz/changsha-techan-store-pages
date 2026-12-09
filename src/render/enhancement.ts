import {HalfFloatType, NoToneMapping, PMREMGenerator} from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {N8AOPostPass} from 'n8ao';
import {EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode} from 'postprocessing';

export function enableEnvironment(renderer, scene) {
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.06);
  room.dispose();
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.45;
  return environment;
}

export function createEnhancedRenderer(renderer, scene, camera) {
  renderer.toneMapping = NoToneMapping;
  const composer = new EffectComposer(renderer, {frameBufferType: HalfFloatType});
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  ao.configuration.halfRes = true;
  ao.configuration.aoRadius = 0.32;
  ao.configuration.intensity = 1.35;
  ao.configuration.gammaCorrection = false;
  composer.addPass(ao);
  composer.addPass(new EffectPass(camera, new SMAAEffect()));
  composer.addPass(new EffectPass(camera,
    new ToneMappingEffect({mode: ToneMappingMode.ACES_FILMIC})));
  return composer;
}
