export * as THREE from 'three/webgpu';

export async function createRenderer() {
  const {WebGPURenderer, VSMShadowMap} = await import('three/webgpu');
  const renderer = new WebGPURenderer({antialias: true});
  // WebGPU 的 ShadowMap 默认类型是已移除的 PCFSoftShadowMap，组件库/产品库预览
  // 没走门店场景那段设置，于是控制台每个预览都刷一条警告。这里统一成受支持的值。
  renderer.shadowMap.type = VSMShadowMap;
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
  const {WebGLRenderer, PCFShadowMap} = await import('three');
  const fallback = new WebGLRenderer({antialias: true});
  fallback.shadowMap.type = PCFShadowMap;
  return {renderer: fallback, backend: 'WebGL 2'};
}

export function loadEnhancedRendering({webgpu = false} = {}) {
  return webgpu ? import('./webgpuEnhance') : import('./enhancement');
}
