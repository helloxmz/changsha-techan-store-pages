---
name: store-style-to-r3f
description: 设计或修改门店装修风格、PBR 材质和对应的 React Three Fiber 场景。先输出可校验的材质 JSON，再用它生成或更新场景组件。
---

# 门店风格与 R3F 场景

1. 读取项目根目录的 `AGENTS.md`、门店布局和当前材质角色。以 SQLite 中的布局和组件尺寸为准，按用户授权的范围修改。
2. 阅读 [风格概念技能](../interior-concept/SKILL.md) 和 [饰面材料技能](../interior-finishes/SKILL.md)。先确定风格、配色和表面用途，再生成符合 [风格材质 schema](style.schema.json) 的 JSON。使用稳定的材质角色，例如 `floor`、`wall`、`cabinetBody`、`countertop` 和 `coolerGlass`。使用项目支持的材质角色。网页导入用于变更颜色和 PBR 参数，现有贴图由场景管理。
3. 校验 JSON 之后，阅读 [React Three Fiber 技能](../threejs-react-three-fiber/SKILL.md)。生成或更新读取该 JSON 的 R3F 组件，按材质角色绑定现有几何。常规表面使用标准 PBR 材质，需要玻璃透射、清漆或绒面时使用物理材质。底色贴图使用 sRGB，法线、粗糙度、金属度和 AO 贴图作为非颜色数据。网页中先预览，确认后写入 SQLite 草稿的 finish_presets 表。场景从 SQLite 中的 JSON 读取材质参数。
4. 复用现有画布、渲染器、材质和贴图。沿用项目的 WebGPU 优先、WebGL 2 回退、按需绘制和 DPR 上限 2。按任务范围验收完整模型、首页预览与组件预览。用户只要求方案时交付 JSON；用户授权实现时执行组件生成与接入。
