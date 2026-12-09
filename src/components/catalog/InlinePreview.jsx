import {useEffect, useRef, useState} from 'react';
import {previewUrl} from '../../lib/thumbnails.js';

export function InlinePreview({store, component}) {
  const frame = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('loading');
  const {id, name, style} = component;

  useEffect(() => {
    const timeout = setTimeout(() => setStatus('failed'), 15000);
    function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow
          || event.data?.type !== 'component-preview-ready' || event.data.id !== id) return;
      clearTimeout(timeout);
      event.source.postMessage({type: 'component-style-preview', id, style}, location.origin);
      setStatus('ready');
    }
    window.addEventListener('message', receive);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
    };
  }, [attempt, id, style]);

  return <>
    {status !== 'failed' && <iframe key={attempt} ref={frame} className="inline-model"
      data-ready={status === 'ready'} title={name + '的交互式 3D 预览'} src={previewUrl(store, id)} />}
    {status === 'loading' && <span className="inline-preview-action" role="status">正在加载 3D 预览…</span>}
    {status === 'failed' && <button className="inline-preview-action" type="button" onClick={() => {
      setStatus('loading');
      setAttempt(value => value + 1);
    }}>重试 3D 预览</button>}
  </>;
}

