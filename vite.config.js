import {copyFile, readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {defineConfig} from 'vite';

const stores = await readdir('门店', {withFileTypes: true});
const storePages = stores.filter(store => store.isDirectory()).flatMap(store =>
  ['平面.html', '模型.html'].map(page => resolve('门店', store.name, 'DEV', page))
);

export default defineConfig({
  base: './',
  esbuild: {jsx: 'automatic'},
  build: {
    rollupOptions: {
      input: [resolve('index.html'), resolve('组件库/index.html'), ...storePages],
    },
  },
  plugins: [{
    name: 'copy-pages-marker',
    async writeBundle({dir}) {
      await copyFile('.nojekyll', resolve(dir, '.nojekyll'));
    },
  }],
});
