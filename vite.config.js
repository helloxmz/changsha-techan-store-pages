import {copyFile, readdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {refreshSnapshot} from './scripts/build-data-snapshot.mjs';

// 单入口：首页、组件库、产品库、门店模型与平面图都由 index.html + 查询参数分发。

export default defineConfig({
  base: './',
  build: {
    // 快照分片与缩略图必须各自成为独立文件：小于 4KB 的资源默认会被内联成
    // data URI 塞进 JS 包，那就变成"不管用不用都下载"，正好抵消按需加载。
    assetsInlineLimit: file => (/[.](json|webp)$/.test(file) ? false : undefined),
    rollupOptions: {
      input: resolve('index.html'),
    },
  },
  plugins: [react(), {
    // 仅本地开发：把浏览器里的 SQLite 草稿写回项目文件，方便直接进 git。
    name: 'local-database-writer',
    apply: 'serve',
    async configureServer(server) {
      await refreshSnapshot('开发服务器启动');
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
            await writeFile(resolve('data/store-design.sqlite'), bytes);
            // 数据库变了，只读快照必须跟着变，否则页面会读到旧数据
            await refreshSnapshot('写回数据库');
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
    name: 'store-data-snapshot',
    async buildStart() {
      // 构建前生成，保证 dist 里的快照与 sqlite 一致
      await refreshSnapshot('构建');
    },
  }, {
    name: 'copy-pages-marker',
    async writeBundle({dir}) {
      await copyFile('.nojekyll', resolve(dir, '.nojekyll'));
      // 注意：不要给 sql-wasm.wasm 加 preload。只读页面已经改用 JSON 快照，
      // 预加载会强制每个页面都下载 688KB，正好抵消这个优化。
    },
  }],
});
