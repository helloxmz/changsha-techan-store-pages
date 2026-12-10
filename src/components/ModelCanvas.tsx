import {useLayoutEffect} from 'react';
import {createRoot, useFrame, useThree} from '@react-three/fiber';

function StoreFrame({renderFrame, onReady, children}) {
  useFrame(renderFrame, 1);
  const advance = useThree(state => state.advance);
  useLayoutEffect(() => {
    onReady(() => advance(performance.now(), false));
  }, [advance, onReady]);
  // children 是声明式场景内容（目前只有已迁移的柜体），其余几何仍由命令式代码构建。
  return <>{children}</>;
}

export async function mountModelCanvas({renderer, scene, camera, host, dpr, renderFrame, redraw, children}: {
  renderer: any; scene: any; camera: any; host: any; dpr: number;
  renderFrame: (time: number, delta?: number) => void;
  redraw: (advance: any) => void;
  children?: React.ReactNode;
}) {
  const root = createRoot(renderer.domElement);
  camera.manual = true;
  try {
    await root.configure({
      gl: renderer,
      scene,
      camera,
      dpr,
      // 必须传对象而不是布尔值：R3F 收到布尔值会把 shadowMap.type 强制改成
      // PCFSoftShadowMap（three 已移除），WebGPU 下每个预览页都会刷一条警告。
      shadows: {enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type},
      size: {width: host.clientWidth, height: host.clientHeight, top: 0, left: 0},
      frameloop: 'never',
      flat: true,
    });
    // The viewport stylesheet sizes the canvas as its host resizes.
    renderer.domElement.style.removeProperty('width');
    renderer.domElement.style.removeProperty('height');
    root.render(<StoreFrame renderFrame={renderFrame} onReady={redraw}>{children}</StoreFrame>);
    return () => root.unmount();
  } catch (error) {
    root.unmount();
    throw error;
  }
}
