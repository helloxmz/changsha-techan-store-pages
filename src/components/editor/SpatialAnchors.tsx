import {useState} from 'react';

export function SpatialAnchors({controls, disabled, captureId}) {
  const [images, setImages] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function capture() {
    setBusy(true);
    setImages(null);
    setStatus('正在提取当前视角…');
    try {
      setImages(await controls.actions.captureAnchors());
      setStatus('已提取同一视角的两张 PNG。');
    } catch (error) {
      console.error(error);
      setStatus('导出失败，请调整视角或刷新后重试。');
    } finally {
      setBusy(false);
    }
  }

  const current = images && images.id === captureId;
  const stale = images && !current;
  return <>
    <button type="button" disabled={disabled || busy} onClick={capture}>提取空间锚点</button>
    {current && <>
      <a href={images.color} download={`spatial-anchor-color-${images.id}.png`}>下载彩色图</a>
      <a href={images.depth} download={`spatial-anchor-depth-${images.id}.png`}>下载深度图</a>
    </>}
    <output role="status">{stale ? '视角已变化，请重新提取空间锚点。' : status}</output>
  </>;
}
