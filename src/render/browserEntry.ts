export * as THREE from 'three/webgpu';

export async function createRenderer() {
  const {WebGPURenderer} = await import('three/webgpu');
  const renderer = new WebGPURenderer({antialias: true});
  try {
    await renderer.init();
    if (renderer.backend.isWebGPUBackend) return {renderer, backend: 'WebGPU'};
  } catch (error) {
    console.warn('WebGPU initialization failed. Retrying with WebGL 2.', error);
  }
  try {
    renderer.dispose();
  } catch (error) {
    console.warn('Could not dispose the unused renderer.', error);
  }
  const {WebGLRenderer} = await import('three');
  return {renderer: new WebGLRenderer({antialias: true}), backend: 'WebGL 2'};
}

export function loadEnhancedRendering({webgpu = false} = {}) {
  return webgpu ? import('./webgpuEnhance') : import('./enhancement');
}
