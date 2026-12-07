# 长沙特产店项目指引

- 先检查需求的前提、逻辑和缺失信息。独立判断，区分可核实的事实、预测和设计意见。
- 涉及尺寸、数据和结论时，优先核对仓库数据及实测依据。发现方案有风险时，说明依据、代价和替代方案。
- 前端设计优先使用 `ui-ux-pro-max` 和 `frontend-design`。

## Three.js 技能

修改门店 3D 模型、首页 3D 预览或组件库 3D 预览时，使用 [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) 中与任务对应的技能。开始前读对应的 `SKILL.md`，按任务只加载所需技能。

| 任务 | 技能 |
| --- | --- |
| 场景、相机、渲染和取景 | `threejs-fundamentals` |
| 柜体、设备、墙面和其他几何体 | `threejs-geometry` |
| 配色、表面效果、灯光和贴图 | 按需使用 `threejs-materials`、`threejs-lighting`、`threejs-textures` |
| 旋转、缩放、拖动和对象拾取 | `threejs-interaction` |
| 卡顿、绘制开销和显存 | `threejs-performance` |

### 3D 建模流程

1. **先确认任务范围。** 区分实际摆位与尺寸调整、组件造型调整、材质与渲染调整。仅优化效果时沿用现有摆位、尺寸和设备净空。尺寸缺少实测时沿用有据可查的示意值并标注待测，保留设计值与实测值的区别。
2. **以 SQLite 为数据来源。** 门店尺度、点位及组件定义来自 `数据/门店设计.sqlite`。新增或调整组件时沿用稳定的组件 ID 和点位 ID，经 `组件库/解析组件.js` 解析标准规格与点位覆盖。平面图与 3D 使用同一份布局，沿用项目现有坐标换算，检查宽、深、高和朝向，尤其是靠墙柜、入口设备和门扇。
3. **复用组件绘制。** 能跨门店复用的柜体、设备和主题墙放进 `组件库/` 的对应绘制代码，门店页负责场地专属结构和摆放。用清晰的几何轮廓、台面和立面表达主要体积，再补门缝、把手和陈列细节。多数相同小物件优先评估实例化或共享几何体、材质。
4. **保留可读的视角。** 用斜视看整体，入口和店尾视角检查朝向及遮挡，俯视核对过道和净空。尺寸与机电标签沿用独立显示开关。写实渲染用于比较效果，施工判断以经核实的尺寸和现场条件为准。

### 门店材质和渲染方案

做写实效果优化时，优先评估以下组合。按画面收益和移动端开销选择启用项。

| 技术 | 技能与用法 |
| --- | --- |
| PBR 物理材质 | 读 `threejs-materials`。按表面设置粗糙度和金属度，玻璃、透明涂层等需要额外物理属性的部位优先评估 `MeshPhysicalMaterial`，常规墙面和木板可以使用 `MeshStandardMaterial`。 |
| 环境光与反射 | 读 `threejs-lighting`，加载 HDR 时同时读 `threejs-loaders`。使用版本兼容的 `RoomEnvironment` 或 HDR 环境图供 PBR 采样。程序生成的环境场景用 PMREM 预过滤，HDR 按当前渲染器的预过滤机制接入。 |
| 色调映射与后期处理 | 读 `threejs-postprocessing`。先检查渲染器的色调映射、曝光与颜色输出，确有画面收益时再加入后期通道。色调映射和颜色空间转换各执行一次。 |
| 风格配置表 | 继续复用项目现有配色表和按部位覆盖的规则。按材质角色集中配置颜色、粗糙度、金属度，并按方案配置环境光强度和曝光。切换风格时保持布局和尺寸一致，便于比较。 |

Three.js 核心库和新增 addon 使用同一版本。所有新增或修改的 3D 场景、组件模型、首页预览和缩略图均以 `WebGPURenderer` 为目标。WebGL 2 仅作为 WebGPU 不可用或初始化失败时的兼容回退。使用核心材质与几何 API 时确认其 WebGPU 支持，不新增 GLSL `ShaderMaterial`、`onBeforeCompile`、WebGL 专属 render target 或仅面向 `WebGLRenderer` 的后期效果。自定义 shader 与后期效果优先采用 TSL 和 WebGPU 管线。

### 当前增强管线与验收

- 项目使用 Three.js r187。R3F 挂载场景，优先初始化 WebGPURenderer，无法使用时以 WebGLRenderer 提供 WebGL 2 回退。版本以锁文件为准。开发运行 `npm ci` 和 `npm run dev`，使用 `npm run build` 生成 `dist/`，再用 `npm run preview` 检查生产构建。GitHub Pages 使用 GitHub Actions 工作流部署 `dist/`，保留原有页面 URL。
- WebGPU 渲染器使用 `setPixelRatio()` 与 `setSize()` 配置画布尺寸。读取初始化后的实际 backend，以此选择阴影设置并在界面标示当前渲染器。首页、组件缩略图和完整模型共享 WebGPU/WebGL 2 兼容路径。
- WebGPU 写实增强使用 TSL 管线，包含 GTAO、轻微泛光、RoomEnvironment 与 ACES。WebGL 2 回退使用 N8AO、SMAA 和独立的 ACES 通道。
- 调整材料时按表面性质选属性。真实玻璃才考虑透射，烤漆或釉面才加透明涂层，布帘才试绒面。使用与几何体 UV 匹配的遮蔽贴图，按画面对照调整强度。常规与增强模式用同一视角和配色比较，注意高光过曝、暗部压黑和透明材质异常。
- 修改点位或绘制代码后验证平面图、完整模型、首页嵌入和组件库全部组件的详情与缩略图。验证 WebGPU 实际 backend、WebGL 2 回退、视角切换、缩放、窗口尺寸变化和重新打开页面。分别报告浏览器测试、手机尺寸模拟和真机性能测试，依据实际测量判断交互开销。

### 缺失时自动安装

1. 已在会话技能清单中的技能，直接通过其提供的位置读取。若清单未列出，检查 `$CODEX_HOME/skills/<技能名>/SKILL.md`。未设置 `CODEX_HOME` 时使用 `~/.codex`。
2. 如所需技能缺失，在 Codex 中优先用 `skill-installer`。只安装缺失的技能，不覆盖已安装的版本。以下以几何技能为例，将路径换成所需技能的仓库目录。
   ```sh
   python3 "${CODEX_HOME:-$HOME/.codex}/skills/.system/skill-installer/scripts/install-skill-from-github.py" \
     --repo CloudAI-X/threejs-skills --path skills/threejs-geometry
   ```
3. 安装后检查目标 `SKILL.md`，在当前任务中直接读取并继续。如安装失败，记录实际错误，并结合项目现有实现与对应版本的官方文档继续可完成的工作。

应用技能示例前，核对项目实际使用的 Three.js 版本和渲染器。技能示例可能面向更新版本，采用前验证相关 API 的兼容性。涉及共享绘制逻辑时，验证完整门店模型、首页嵌入预览和组件库预览。

## React 与 React Three Fiber 开发参考

后续 React 开发须先对照以下三个项目，按功能参考其结构，并在涉及 3D 的改动中核对当前 Three.js 与 R3F 版本。

| 参考项目 | 应用范围 |
| --- | --- |
| [interior-designer](https://github.com/AakashSanganiNeu/interior-designer) | 平面设计、组件检查面板和 3D 视图的组织方式。页面与场景逻辑分别维护，3D 按需加载。 |
| [Home_View](https://github.com/lohith9/Home_View) | 平面图和 3D 共用一份设计数据，界面状态与门店设计数据分开。SQLite 是门店数据来源。 |
| [pmndrs/react-three-examples](https://github.com/pmndrs/react-three-examples) | R3F 场景组件、WebGPU 与 TSL 后期处理、按需渲染和 Pages 子路径部署。核对示例 API 与本项目安装版本。 |

页面和表单由 React 管理，3D 场景由 R3F 挂载。几何、材质和布局算法可复用现有 Three.js 模块。保留已有页面地址、SQLite 草稿与发布流程、WebGPU 优先和 DPR 上限 2。
