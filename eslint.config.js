// 对齐参考项目 Home_View 的 flat config，并加入 TypeScript 支持。
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import {defineConfig, globalIgnores} from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', 'src/data/vendor/**']),
  {
    files: ['**/*.{ts,tsx,mjs}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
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
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', {varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_'}],
      // 迁移期允许显式 any，便于逐步收敛 Three.js 动态边界
      '@typescript-eslint/no-explicit-any': 'off',
      'no-empty': ['error', {allowEmptyCatch: true}],
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // 页面与入口自己调用 createRoot，不是纯组件模块，Fast Refresh 规则不适用
    files: ['src/pages/**', 'src/entry/**', 'src/App.ts', 'src/components/ModelCanvas.tsx'],
    rules: {'react-refresh/only-export-components': 'off'},
  },
]);
