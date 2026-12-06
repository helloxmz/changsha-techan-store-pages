const search = document.querySelector('#search');
const category = document.querySelector('#category');
const catalog = document.querySelector('#catalog');
const count = document.querySelector('#count');
const detail = document.querySelector('dialog');
const preview = detail.querySelector('iframe');
const styleForm = document.querySelector('#style-form');
const publish = document.querySelector('#publish');
const fields = Object.fromEntries(['body','accent'].map(role => [role, {
  checkbox: document.querySelector(`[data-color="${role}"]`),
  color: document.querySelector(`#${role}-color`),
  fallback: role === 'body' ? '#946640' : '#254738'
}]));
const finish = document.querySelector('#finish');
const saveStatus = document.querySelector('#save-status');
const usageList = document.querySelector('#usage');
const endpoint = '/api/component-styles';
let editable = false;
let saving = false;
let selected;
const previewTemplate = '长沙黄兴广场沃尔玛侧街店';
const modelUrl = store => `../门店/${encodeURIComponent(store)}/DEV/模型.html`;

const componentPreviewUrl = id => `${modelUrl(previewTemplate)}?component-preview=${encodeURIComponent(id)}`;
const previewOrigin = location.protocol === 'file:' ? '*' : location.origin;

function element(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

for (const name of new Set(componentCatalog.map(component => component.category))) {
  const choice = document.createElement('input');
  choice.type = 'checkbox';
  choice.value = name;
  const label = element('label', '');
  label.append(choice, name);
  category.append(label);
}

function renderSwatches(entry) {
  const {style} = entry.component;
  entry.swatches.replaceChildren();
  for (const color of [style.body, style.accent].filter(Boolean)) {
    const swatch = element('span', '', 'swatch');
    swatch.style.backgroundColor = color;
    swatch.title = color;
    entry.swatches.append(swatch);
  }
  entry.swatches.append(style.finish === 'grain' ? '木纹' :
    style.finish === 'matte' ? '纯色哑光' :
    Object.keys(style).length ? '自定义配色' : '继承门店配色');
}

const entries = componentCatalog.map(component => {
  const usage = Object.entries(componentUsage[component.id] ?? {});
  const quantity = usage.reduce((sum, [, placements]) => sum + placements.length, 0);
  const size = [component.width_m, component.depth_m, component.height_m]
    .filter(value => value !== null).map(value => value.toFixed(2)).join(' × ');
  const row = element('li', '');
  const card = element('button', '', 'card');
  card.type = 'button';
  card.setAttribute('aria-haspopup', 'dialog');
  const swatches = element('span', '', 'swatches');
  const thumbnail = element('span', '载入预览…', 'card-preview');
  thumbnail.setAttribute('aria-hidden', 'true');
  card.append(thumbnail, element('span', component.category, 'spec'), element('span', component.name, 'name'),
    element('span', `${size} m · ${quantity} 处引用`, 'spec'), swatches);
  row.append(card);
  catalog.append(row);
  const entry = {component, row, card, thumbnail, swatches, usage, size,
    searchable: [component.name, component.id, ...usage.flatMap(([store, placements]) => [store,...placements])]
      .join(' ').toLowerCase()};
  renderSwatches(entry);
  card.addEventListener('click', () => openDetail(entry));
  return entry;
});

function filter() {
  const query = search.value.trim().toLowerCase();
  const selectedCategories = new Set([...category.querySelectorAll('input:checked')].map(input => input.value));
  let visible = 0;
  for (const {row, component, searchable} of entries) {
    row.hidden = (selectedCategories.size > 0 && !selectedCategories.has(component.category)) || !searchable.includes(query);
    if (!row.hidden) visible++;
  }
  count.textContent = visible ? `共 ${visible} 种组件` : '没有找到匹配的组件';
}

function readStyle() {
  const style = {};
  for (const [role, field] of Object.entries(fields)) {
    if (field.checkbox.checked) style[role] = field.color.value;
  }
  if (finish.value) style.finish = finish.value;
  return style;
}

function updateDraft() {
  if (!selected) return;
  for (const field of Object.values(fields)) field.color.disabled = !field.checkbox.checked;
  const style = readStyle();
  const previous = selected.component.style;
  const changed = ['body','accent','finish'].some(key => style[key] !== previous[key]);
  publish.disabled = !editable || saving || !changed;
  preview.contentWindow?.postMessage({type:'component-style-preview', id:selected.component.id, style},
    previewOrigin);
}

function setFields(style) {
  for (const [role, field] of Object.entries(fields)) {
    field.checkbox.checked = Boolean(style[role]);
    field.color.value = style[role] ?? field.fallback;
  }
  finish.value = style.finish ?? '';
}

function openDetail(entry) {
  selected = entry;
  const {component, usage, size} = entry;
  document.querySelector('#detail-name').textContent = component.name;
  document.querySelector('#detail-spec').textContent = `${component.id} · 参考横宽 × 进深${component.height_m === null ? '' : ' × 高'} ${size} m`;
  document.querySelector('#accent-row').hidden = ['drip-tray'].includes(component.kind);
  finish.closest('label').hidden = component.kind === 'changsha-wall';
  setFields(component.style);
  saveStatus.textContent = editable ? '' : '当前可试色。使用本地编辑服务打开后即可保存。';
  usageList.replaceChildren();
  for (const [store, placements] of usage) {
    const row = element('li', '');
    const link = element('a', store);
    link.href = modelUrl(store);
    link.target = '_blank';
    row.append(link, document.createTextNode(` · ${placements.join('、')}`));
    usageList.append(row);
  }
  if (!usage.length) usageList.append(element('li','暂无门店引用'));
  detail.showModal();
  preview.src = componentPreviewUrl(component.id);
  updateDraft();
}

function isBackdropPointer(event) {
  const {left, right, top, bottom} = detail.getBoundingClientRect();
  return event.target === detail &&
    (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom);
}

let startedOnBackdrop = false;
detail.addEventListener('pointerdown', event => {
  startedOnBackdrop = event.button === 0 && isBackdropPointer(event);
});
detail.addEventListener('click', event => {
  if (startedOnBackdrop && isBackdropPointer(event)) detail.close();
  startedOnBackdrop = false;
});

detail.addEventListener('close', () => {
  startedOnBackdrop = false;
  preview.removeAttribute('src');
  selected = undefined;
});
preview.addEventListener('load', updateDraft);
styleForm.addEventListener('input', updateDraft);
document.querySelector('#reset').addEventListener('click', () => {
  setFields({});
  updateDraft();
});
styleForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!selected || publish.disabled) return;
  const entry = selected;
  saving = true;
  updateDraft();
  try {
    const response = await fetch(endpoint, {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:entry.component.id, style:readStyle(), previous:entry.component.style})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    entry.component.style = result.style;
    renderSwatches(entry);
    queueThumbnail(entry);
    if (selected === entry) saveStatus.textContent = '已保存，引用此组件的模型将读取新样式。';
    try {
      localStorage.setItem('store-component-styles', String(Date.now()));
    } catch {
      // Reloading a model also reads the updated catalog.
    }
  } catch (error) {
    if (selected === entry) saveStatus.textContent = error.message || '保存失败';
  } finally {
    saving = false;
    updateDraft();
  }
});

search.addEventListener('input', filter);
category.addEventListener('change', filter);
filter();
if (location.hostname === '127.0.0.1') {
  fetch(endpoint).then(response => response.ok ? response.json() : null).then(result => {
    editable = result?.editable === true;
    if (editable && selected) saveStatus.textContent = '';
    updateDraft();
  }).catch(() => {});
}


const thumbnailQueue = new Set();
let renderingThumbnail = false;

function queueThumbnail(entry) {
  thumbnailQueue.add(entry);
  if (!renderingThumbnail) renderThumbnails();
}

async function renderThumbnails() {
  renderingThumbnail = true;
  try {
    for (const entry of thumbnailQueue) {
      thumbnailQueue.delete(entry);
      if (entry.row.hidden) continue;
      const style = entry.component.style;
      const imageUrl = await captureThumbnail(entry.component.id, style);
      if (style !== entry.component.style) continue;
      if (!imageUrl) {
        entry.thumbnail.textContent = '预览暂不可用';
        continue;
      }
      const image = document.createElement('img');
      image.alt = '';
      image.src = imageUrl;
      entry.thumbnail.replaceChildren(image);
    }
  } finally {
    renderingThumbnail = false;
  }
}

function captureThumbnail(id, style) {
  return new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.className = 'thumbnail-renderer';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.title = '组件缩略图渲染';
    function finish(url) {
      clearTimeout(timeout);
      removeEventListener('message', receive);
      frame.remove();
      resolve(url);
    }
    function receive(event) {
      if (event.source !== frame.contentWindow || (previewOrigin !== '*' && event.origin !== previewOrigin)) return;
      if (event.data?.type !== 'component-thumbnail' || event.data.id !== id) return;
      const url = event.data.url;
      finish(typeof url === 'string' && url.startsWith('data:image/png;base64,') ? url : null);
    }
    const timeout = setTimeout(() => finish(null), 12000);
    addEventListener('message', receive);
    frame.addEventListener('load', () => frame.contentWindow.postMessage({
      type: 'component-thumbnail-request', id, style
    }, previewOrigin), {once:true});
    frame.src = componentPreviewUrl(id);
    document.body.append(frame);
  });
}

const thumbnailEntries = new Map(entries.map(entry => [entry.row, entry]));
const thumbnailObserver = new IntersectionObserver(changes => {
  for (const change of changes) {
    const entry = thumbnailEntries.get(change.target);
    if (change.isIntersecting && !entry.thumbnail.querySelector('img')) queueThumbnail(entry);
  }
}, {rootMargin:'250px'});
for (const entry of entries) thumbnailObserver.observe(entry.row);
