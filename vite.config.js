import {copyFile, readdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

const stores = await readdir('门店', {withFileTypes: true});
const storePages = stores.filter(store => store.isDirectory()).flatMap(store =>
  ['平面.html', '模型.html', 'DEV/平面.html', 'DEV/模型.html']
    .map(page => resolve('门店', store.name, page))
);

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: [resolve('index.html'), resolve('组件库/index.html'), resolve('产品库/index.html'), ...storePages],
    },
  },
  plugins: [react(), {
    // 仅本地开发：把浏览器里的 SQLite 草稿写回项目文件，方便直接进 git。
    name: 'local-database-writer',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__write-database', (request, response) => {
        if (request.method !== 'POST') {
          response.statusCode = 405;
          response.end(JSON.stringify({ok: false, error: '只接受 POST'}));
          return;
        }
        const chunks = [];
        request.on('data', chunk => chunks.push(chunk));
        request.on('end', async () => {
          try {
            const bytes = Buffer.concat(chunks);
            if (bytes.length < 4096) throw new Error('数据太小，拒绝写入');
            if (bytes.subarray(0, 15).toString('utf8') !== 'SQLite format 3') {
              throw new Error('不是合法的 SQLite 文件');
            }
            await writeFile(resolve('数据/门店设计.sqlite'), bytes);
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify({ok: true, bytes: bytes.length}));
          } catch (error) {
            response.statusCode = 500;
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify({ok: false, error: error.message}));
          }
        });
      });
    },
  }, {
    name: 'copy-pages-marker',
    async writeBundle({dir}) {
      await copyFile('.nojekyll', resolve(dir, '.nojekyll'));
    },
  }],
});
