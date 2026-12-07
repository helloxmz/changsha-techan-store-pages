if (location.protocol === 'file:') {
  const notice = document.createElement('p');
  notice.setAttribute('role', 'status');
  notice.textContent = '直接打开 HTML 时，浏览器无法加载 SQLite。请使用 ';
  const link = document.createElement('a');
  link.href = 'http://127.0.0.1:8765/';
  link.textContent = '本地预览';
  notice.append(link, '。');
  document.body.prepend(notice);
}
