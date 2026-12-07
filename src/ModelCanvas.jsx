import {useLayoutEffect} from 'react';
import {createRoot, useFrame, useThree} from '@react-three/fiber';

function StoreFrame({renderFrame, onReady}) {
  useFrame(renderFrame, 1);
  const advance = useThree(state => state.advance);
  useLayoutEffect(() => {
    onReady(() => advance(performance.now(), false));
  }, [advance, onReady]);
  return null;
}

export async function mountModelCanvas({renderer, scene, camera, host, dpr, renderFrame, redraw}) {
  const root = createRoot(renderer.domElement);
  camera.manual = true;
  try {
    await root.configure({
      gl: renderer,
      scene,
      camera,
      dpr,
      shadows: renderer.shadowMap.enabled ? {type: renderer.shadowMap.type} : false,
      size: {width: host.clientWidth, height: host.clientHeight, top: 0, left: 0},
      frameloop: 'never',
      flat: true,
    });
    // The viewport stylesheet sizes the canvas as its host resizes.
    renderer.domElement.style.removeProperty('width');
    renderer.domElement.style.removeProperty('height');
    root.render(<StoreFrame renderFrame={renderFrame} onReady={redraw} />);
    return () => root.unmount();
  } catch (error) {
    root.unmount();
    throw error;
  }
}
