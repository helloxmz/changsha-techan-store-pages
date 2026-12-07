import {copyFile, readdir} from 'node:fs/promises';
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
    name: 'copy-pages-marker',
    async writeBundle({dir}) {
      await copyFile('.nojekyll', resolve(dir, '.nojekyll'));
    },
  }],
});
