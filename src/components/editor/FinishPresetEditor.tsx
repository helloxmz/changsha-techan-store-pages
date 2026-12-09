import {useState} from 'react';
import {saveFinishPresetDraft} from '../../data/readData';
import {validateFinishPreset} from '../../data/colorScheme';
import type {ModelControls, ModelState} from '../../types';

export function FinishPresetEditor({controls, state}: {controls: ModelControls; state: ModelState}) {
  const [pending, setPending] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function importPreset(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 64 * 1024) throw new Error('请选择小于 64 KB 的配色 JSON。');
      const preset = validateFinishPreset(JSON.parse(await file.text()));
      controls.actions.previewPreset(preset);
      setPending(preset);
      setStatus('正在预览「' + preset.style.name + '」。保存后写入 SQLite 草稿。');
    } catch (error) {
      setStatus(error instanceof SyntaxError ? '无法解析 JSON，请检查文件格式。' : error.message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!pending || busy) return;
    if (state.presets.some(preset => preset.style.id === pending.style.id)
        && !confirm('用导入的配置更新同 ID 的配色方案？')) return;
    setBusy(true);
    try {
      await saveFinishPresetDraft(pending);
      controls.actions.commitPreset(pending);
      setPending(null);
      setStatus('已保存到 SQLite 草稿。可在首页发布到 GitHub。');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  function exportPreset() {
    const preset = state.preview ?? state.presets.find(item => item.style.id === state.palette);
    if (!preset) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(preset, null, 2) + '\n'], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = preset.style.id + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="toolbar-group palette-tools" role="group" aria-label="管理配色方案">
    <label className="file-action">导入配色 JSON<input type="file" accept=".json,application/json"
      disabled={!state.ready || busy} onChange={importPreset} /></label>
    <button type="button" disabled={!state.ready} onClick={exportPreset}>导出配色</button>
    <button type="button" disabled={!pending || busy} onClick={save}>保存配色草稿</button>
    <output role="status">{status}</output>
  </div>;
}
