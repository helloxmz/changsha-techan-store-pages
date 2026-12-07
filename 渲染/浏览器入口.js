export * as THREE from 'three/webgpu';

export async function createRenderer() {
  const {WebGPURenderer} = await import('three/webgpu');
  const renderer = new WebGPURenderer({antialias: true});
  try {
    await renderer.init();
  } catch (error) {
    console.warn('WebGPU initialization failed. Retrying with WebGL 2.', error);
    renderer.dispose();
    const fallback = new WebGPURenderer({antialias: true, forceWebGL: true});
    await fallback.init();
    return {renderer: fallback, backend: 'WebGL 2'};
  }
  return {
    renderer,
    backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2',
  };
}

export function loadEnhancedRendering({webgpu = false} = {}) {
  return webgpu ? import('./WebGPU画质增强.js') : import('./画质增强.js');
}
