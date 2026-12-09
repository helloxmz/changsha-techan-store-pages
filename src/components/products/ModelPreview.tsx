import {useEffect, useRef, useState} from 'react';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createRenderer} from '../../render/browserEntry';
import {mountModelCanvas} from '../ModelCanvas';
import {createProductScene} from '../../domain/products/productScene';

export default function ProductPreview({product, compact = false}) {
  const hostRef = useRef(null);
  const controlsRef = useRef(null);
  const [status, setStatus] = useState('正在加载 3D 模型…');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    let cancelled = false;
    let renderer;
    let disposeScene;
    let controls;
    let observer;
    let unmount;
    let draw;
    let frame = 0;

    function requestDraw() {
      if (!cancelled && draw && !frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          draw();
        });
      }
    }

    async function start() {
      const graphics = await createRenderer();
      if (cancelled) {
        graphics.renderer.dispose();
        return;
      }
      renderer = graphics.renderer;
      host.append(renderer.domElement);
      const {scene, camera, dispose} = createProductScene(product);
      disposeScene = dispose;
      if (compact) camera.zoom = 1.16;
      controls = new OrbitControls(camera, renderer.domElement);
      controlsRef.current = controls;
      controls.target.set(0, .72, 0);
      controls.enablePan = false;
      controls.enableZoom = !compact;
      controls.minDistance = 2;
      controls.maxDistance = 7;
      controls.update();
      controls.saveState();
      controls.addEventListener('change', requestDraw);

      const dpr = Math.min(window.devicePixelRatio, 2);
      function resize() {
        const {clientWidth: width, clientHeight: height} = host;
        if (!width || !height) return;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        requestDraw();
      }

      resize();
      const stop = await mountModelCanvas({
        renderer, scene, camera, host, dpr,
        renderFrame() { renderer.render(scene, camera); },
        redraw(advance) {
          if (cancelled) return;
          draw = advance;
          resize();
          setStatus(graphics.backend);
          setReady(true);
        },
      });
      if (cancelled) {
        stop();
        return;
      }
      unmount = stop;
      observer = new ResizeObserver(resize);
      observer.observe(host);
    }

    start().catch(error => {
      if (cancelled) return;
      console.error(error);
      setStatus('无法启动 3D 预览，请关闭后重试。');
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      controls?.dispose();
      controlsRef.current = null;
      unmount?.();
      disposeScene?.();
      renderer?.domElement.remove();
      renderer?.dispose();
    };
  }, [product, compact]);

  return <>
    <div className="product-viewport" ref={hostRef} role="img" aria-label={product.name + '的交互式 3D 示意'} />
    {compact && !ready && <p className="card-model-status" role="status">{status}</p>}
    {!compact && <div className="preview-tools">
      <p role="status">{status}</p>
      <button type="button" onClick={() => controlsRef.current?.reset()}>重置视角</button>
    </div>}
  </>;
}
