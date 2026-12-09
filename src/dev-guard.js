// 用 file:// 直接打开时给出可操作的提示（Vite 需要走 dev/preview 服务）。
if (location.protocol === 'file:') {
  const notice = document.createElement('p');
  notice.setAttribute('role', 'status');
  notice.textContent = '请在项目目录运行 npm run dev，或构建后运行 npm run preview，再打开终端显示的网址。';
  document.body.prepend(notice);
}
