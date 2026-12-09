# 布局编辑器回归

交互层改动（`src/render/store/storeScene.ts` 的选中、拖动、碰撞、对齐、撤销）必须跑完这五套再声明完成。
这些断言覆盖的是"功能被改坏但构建仍然通过"的情况——构建通过不代表编辑能用。

## 一键运行

```sh
./tests/regression/run.sh
```

脚本会自己起一个开发服务器（默认 `5199`）和无头 Chrome（CDP 默认 `9333`），跑完自动清理。
必须用 dev server：生产构建会剥离 `window.__storeEditor` 调试钩子。

可覆盖的环境变量：`BASE_URL`、`CDP_PORT`、`STORE`、`CHROME`。

## 套件

| 文件 | 覆盖 |
| --- | --- |
| `01-drag-and-snap.mjs` | 拖动、10 mm 吸附、旋转、增删、保存、刷新还原、悬停光标 |
| `02-collision-and-undo.mjs` | 编辑模式左键不转视角、右键可转、碰撞贴停、撤销重做、组件用量同步 |
| `03-experience.mjs` | 对齐参考线、悬停高亮、数值定位、复制、聚焦、Toast、双指缩放 |
| `04-height-and-align.mjs` | 真实高度堆叠、岛台可编辑、贴墙对齐与撤销 |
| `05-multi-select.mjs` | 多选、整组拖动与形状保持、整组对齐、整组移出与撤销 |
| `06-safety-and-distribute.mjs` | 两件净距、Esc 取消拖动、自动保存、离开保护、等距分布 |
| `07-angle-and-reuse.mjs` | 任意角度包围盒数学、插墙拒绝、净距标签、布局 JSON 导出与导入 |
| `08-page-smoke.mjs` | 五个入口都能渲染且无 JS 异常、每个页面模块都 import 了自己的样式表、组件库样式真的生效（`#catalog` 为网格列表）、组件库缩略图仍能生成、组件详情能打开 |
| `09-screenshot-hash.mjs` | 模型页 overview 整页截图哈希 = `50e260c2`（改动结构/材质后逐像素未变） |
| `10-component-preview-hash.mjs` | 组件库岛台预览页整页截图哈希 = `6e164d42`（验 `component-preview` 路径未被结构/配色改动影响） |

`09-screenshot-hash.mjs` 不在 `run.sh` 的默认序列里：它比对固定哈希，画面有意调整后必然失败。
需要时单独跑（dev server 与无头 Chrome 先起好）：

```sh
CDP_PORT=9333 BASE_URL=http://localhost:5199 node tests/regression/09-screenshot-hash.mjs
```

期望值可用 `EXPECT_HASH` 覆盖，`SHOT_PATH` 指定保存位置（默认 `/tmp/model-overview.png`）。

## 前提

- 页面依赖 `window.__storeEditor`（仅 `import.meta.env.DEV` 暴露）。
- 断言读取的平面坐标是**项目单位**，1 单位 ≈ 3.93 mm（x）/ 3.73 mm（y），换算见 `AGENTS.md`。
