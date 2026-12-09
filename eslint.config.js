// 对齐参考项目 Home_View 的 flat config：js recommended + react-hooks + react-refresh。
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import {defineConfig, globalIgnores} from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', 'src/data/vendor/**']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {...globals.browser, ...globals.node},
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: {jsx: true},
        sourceType: 'module',
      },
    },
    rules: {
      // 与参考项目一致：允许大写开头的未使用标识符（组件占位）
      'no-unused-vars': ['error', {varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_'}],
      // 我们的 Three.js 模块会按需丢弃一些返回值
      'no-empty': ['error', {allowEmptyCatch: true}],
      // effect 里重置上一次结果（清空缩略图）是合理用法，降为提醒
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // 页面与入口自己调用 createRoot，不是纯组件模块，Fast Refresh 规则不适用
    files: ['src/pages/**', 'src/entry/**', 'src/App.js', 'src/components/ModelCanvas.jsx'],
    rules: {'react-refresh/only-export-components': 'off'},
  },
]);
