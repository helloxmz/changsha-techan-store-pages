# 长沙特产店项目指引

- 先检查需求的前提、逻辑和缺失信息。独立判断，区分可核实的事实、预测和设计意见。
- 涉及尺寸、数据和结论时，优先核对仓库数据及实测依据。发现方案有风险时，说明依据、代价和替代方案。
- 前端设计优先使用 `ui-ux-pro-max` 和 `frontend-design`。

## 本地开发与部署

- 在项目根目录运行 `./start.sh`。脚本通过 Vite 启动本地开发服务，React 插件提供 Fast Refresh。打开终端显示的地址。手动启动可运行 `npm ci` 再运行 `npm run dev`。
- **单入口**：整个站点只有一个 `index.html`，加载 `src/App.ts`，按查询参数分发：
  `?page=home|model|plan|catalog|products`，门店用 `?store=<门店名>`，`edit` / `component-preview` / `store-preview` 等参数原样透传。早期的中文目录（渲染、组件库、产品库、门店）已并入 `src/`；**数据库单独放在仓库根的 `data/`**（数据不是源码，见下方说明）。顶层只剩 `src/`、`data/`、`tests/`、`docs/`、`index.html` 与配置。
- 新增门店 = **一条 `stores` 记录 + 若干 `fixtures` 记录**，不再需要任何目录或 HTML。已用只插数据的方式实测：新店按自己的层高、轮廓、招牌文字正常出图。
- HTML 只做入口：`doctype`、`meta`、`title`、`#app`、一行模块脚本。样式放 `src/styles/*.css` 并在对应 JSX/JS 里 `import`，不写内联 `<style>` 或业务 `<script>`；`file://` 提示统一走 `src/lib/dev-guard.ts`。
- `npm run build` 生成 `dist/`，`npm run preview` 用于本地查看构建结果。GitHub Pages 的来源为 GitHub Actions，由 `.github/workflows/pages.yml` 构建并发布 `dist/`。

## Three.js 技能

修改门店 3D 模型、首页 3D 预览或组件库 3D 预览时，使用 [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) 中与任务对应的技能。开始前读对应的 `SKILL.md`，按任务只加载所需技能。

涉及渲染、性能或架构审查时，同时按任务参考 [emalorenzo/three-agent-skills](https://github.com/emalorenzo/three-agent-skills)：

- `three-best-practices` 用于 Three.js 渲染循环、GPU 资源释放、材质和 WebGPU/TSL 实现。
- `r3f-best-practices` 用于 R3F 画布生命周期、`useFrame`、React 重渲染与交互状态。

采用示例前对照本项目的依赖版本、WebGPU 优先策略、按需绘制和 DPR 上限 2。

| 任务 | 技能 |
| --- | --- |
| 场景、相机、渲染和取景 | `threejs-fundamentals` |
| 柜体、设备、墙面和其他几何体 | `threejs-geometry` |
| 配色、表面效果、灯光和贴图 | 按需使用 `threejs-materials`、`threejs-lighting`、`threejs-textures` |
| 旋转、缩放、拖动和对象拾取 | `threejs-interaction` |
| 卡顿、绘制开销和显存 | `threejs-performance` |
| R3F 画布、渲染循环及资源生命周期 | `threejs-react-three-fiber` |
| WebGPU 和 TSL 后期效果 | `threejs-postprocessing` |

### 3D 建模流程

1. **先确认任务范围。** 区分实际摆位与尺寸调整、组件造型调整、材质与渲染调整。仅优化效果时沿用现有摆位、尺寸和设备净空。尺寸缺少实测时沿用有据可查的示意值并标注待测，保留设计值与实测值的区别。
2. **以 SQLite 为数据来源。** 门店尺度、点位及组件定义来自 `data/store-design.sqlite`。新增或调整组件时沿用稳定的组件 ID 和点位 ID，经 `src/domain/components/fixtureResolver.ts` 解析标准规格与点位覆盖。平面图与 3D 使用同一份布局，沿用项目现有坐标换算，检查宽、深、高和朝向，尤其是靠墙柜、入口设备和门扇。
3. **复用组件绘制。** 能跨门店复用的柜体、设备和主题墙放进 `src/domain/components/` 的对应绘制代码，门店专属结构放 `src/render/store/structure/`。用清晰的几何轮廓、台面和立面表达主要体积，再补门缝、把手和陈列细节。多数相同小物件优先评估实例化或共享几何体、材质。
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

- 项目使用 React、R3F、Vite 和 Three.js r187，具体版本以 `package.json` 与锁文件为准。R3F 挂载场景，优先初始化 WebGPURenderer，无法使用时以 WebGLRenderer 提供 WebGL 2 回退。
- WebGPU 渲染器使用 `setPixelRatio()` 与 `setSize()` 配置画布尺寸。读取初始化后的实际 backend，以此选择阴影设置并在界面标示当前渲染器。首页、组件缩略图和完整模型共享 WebGPU/WebGL 2 兼容路径。
- WebGPU 写实增强使用 TSL 管线，包含 GTAO、轻微泛光、RoomEnvironment 与 ACES。WebGL 2 回退使用 N8AO、SMAA 和独立的 ACES 通道。
- 调整材料时按表面性质选属性。真实玻璃才考虑透射，烤漆或釉面才加透明涂层，布帘才试绒面。使用与几何体 UV 匹配的遮蔽贴图，按画面对照调整强度。常规与增强模式用同一视角和配色比较，注意高光过曝、暗部压黑和透明材质异常。
- 修改点位或绘制代码后验证平面图、完整模型、首页嵌入、产品库和组件库全部组件的详情与缩略图；改过布局编辑器时额外验证编辑入口、草稿保存与刷新还原。验证 WebGPU 实际 backend、WebGL 2 回退、视角切换、缩放、窗口尺寸变化和重新打开页面。分别报告浏览器测试、手机尺寸模拟和真机性能测试，依据实际测量判断交互开销。

### 缺失时自动安装

1. 优先读取项目内 `.claude/skills/<技能名>/SKILL.md`。项目内缺少时，可查会话技能清单、`~/.codex/skills` 或 `~/.agents/skills`。
2. 缺少上游技能时，核对所属仓库及技能路径，再使用项目内的 `skill-installer` 补到 `.claude/skills`。保留已有版本。以 CloudAI-X 的几何技能为例，在项目根目录运行：
   ```sh
   python3 .claude/skills/skill-installer/scripts/install-skill-from-github.py \
     --repo CloudAI-X/threejs-skills --path skills/threejs-geometry --dest .claude/skills
   ```
3. 安装后检查目标 `SKILL.md` 和它引用的配套文件。安装失败时记录实际错误，结合当前代码和对应版本的官方文档继续。

应用技能示例前，核对项目实际使用的 Three.js 版本和渲染器。技能示例可能面向更新版本，采用前验证相关 API 的兼容性。涉及共享绘制逻辑时，验证完整门店模型、首页嵌入预览和组件库预览。

## 布局编辑器（?edit）

- 入口：首页门店卡片「编辑 3D 布局」→ `?page=model&store=<店>&edit`；模型页工具栏「布局编辑」可切换进出。
- 分工：`src/pages/ModelPage.tsx`（页面）+ `src/state/modelControls.ts`（状态）+ `src/components/editor/*`（面板）管交互；`src/render/store/storeScene.ts` 管门店几何、命中、拖动状态机与撤销；可复用的计算与指示在 `src/render/store/editor/`。新交互经 `controls.actions.*` 暴露，不要在 React 里直接改场景对象。
- `src/render/store/editor/` 六个工厂，新增门店可直接复用（都靠注入依赖，不碰门店几何）：
  - `layoutMath.ts` — `createLayoutMath({storeData, isPlaced})`：单位换算、吸附步长、包围盒、碰撞、贴合、净距、摘要
  - `indicators.ts` — `createIndicatorLayer({THREE, scene, camera, surface, renderer, storeData, previewComponent, X, Z, math, isPlaced, getSelected})`：参考线、网格、落点轮廓、整组包围框、净距标签
  - `persist.ts` — `createFixtureStore({storeData})`：序列化与草稿保存
  - `alignActions.ts` — `createAlignActions({...})`：对齐（单件/整组/组内对齐）、等距分布、角度与数值定位。只读 `selection`，落位仍经 `setFixtureCenter`/`placeFixtureRaw`，碰撞与越界规则不在这里。`moveGroupBy` 留在场景，因为多选拖动也用它
  - `selection.ts` — `createSelection({...})`：raycast 拾取（含细长构件的就近退化）、选择集与多选、高亮/选中描边、按柜体派发 hover/select。**选择集、悬停件与高亮缓存由模块自持**，场景通过返回值引用；`lastBlocker` 这类写入方仍在场景
  - `pointerController.ts` — `createPointerController({...})`：pointerdown/move/up（含双指缩放与平移）、拖动状态机与贴停、Esc 取消、键盘快捷键、`zoomBy` 与滚轮。**相机标量经 `view` 访问器读写**（真正的 `let angle/elevation/span/focusY` 仍在场景，`draw()`/`setView()`/`saveSettings()` 不用改）；返回 `{zoomBy, cancelWheelTimer}`
  门店文件里解构回同名使用（`const {rotatedHalf, clampCenter} = layoutMath`），所以调用点无需改写；新增依赖时同样通过参数注入，不要在模块内引用 `fixtureGroups`、`edit` 这类场景局部变量。
- 单位：平面坐标 1 单位 ≈ 3.93 mm（x）/ 3.73 mm（y），基准是 `stores.layout.scale`（每米单位数）。所有"米"的显示、吸附步长、碰撞与净空容差都要经 scale 换算，不要按 1000 直接除。
- fixtures 数据：`x/y` 是**未旋转矩形的左下角**，不是中心；`rot` 可选（0/90/180/270），缺省朝向由绘制代码按 kind 与 `side` 决定。保存时按构件上的 `rawKeys` 只写回原有或被编辑的键，避免把组件标准规格固化进明细。
- 碰撞：平面相交 **且** 垂直区间重叠超过 2 cm 才算重叠。底标高读 fixture 的 `baseElevation`（来自 `components.base_elevation`），`collision === false` 的构件（接油槽、墙面饰面）不参与碰撞——语义都在库里，代码不按 kind 枚举。
- 手势（编辑模式）：构件上左键拖＝移动，<b>Shift</b> 点构件＝多选；<b>空白处左键拖＝转视角</b>，<b>Shift</b>／中键拖空白＝平移，右键拖＝转视角；单击构件保持选中，只有点空白才取消选择。
- 拖动：过程中不吸附、跟手移动，松手吸附 10 mm；越界或压到别的柜体时沿拖动方向贴住障碍停下，不留重叠结果。多选整组按同一位移移动并整体吸附，保持组内相对关系。
- 撤销：覆盖摆放类操作（移动、旋转、复制、删除、对齐、等距分布、数值定位），不覆盖相机操作。拖动中按 Esc 取消本次拖动并回到起点。
- 多选：≥3 件可水平／垂直等距分布（保留两端，中间均分）；恰好 2 件时面板显示净距，垂直区间不相交的叠放件显示"上下叠放"而不是负净距。
- 数据安全：布局改动后 2.5 s 自动写入草稿（静默，仅在面板状态行显示时间）；仍有未保存改动时用 `beforeunload` 拦截离开。
- 面板层级：多选（≥2）只显示批量面板，单选才显示"选中构件"面板，避免两套对齐按钮重复。
- 旋转：朝向可输入任意角度（0–359），`[`/`]` 每次 1°、Shift 为 15°。`rotatedHalf()` 按真实角度算 AABB，不是 90° 查表。
- 净距：拖动时在画布上投影标签，每轴只显示较窄的一侧；两侧等距时两个都显示并高亮（`measure--equal`），窄于 0.9 m 标为 `measure--narrow`。
- 地面网格：按门店轮廓（`storeData.footprint`）用 `ShapeGeometry` 铺 1 m 网格，UV 以米为单位，编辑态不透明度 0.28、拖动时 0.62、退出编辑隐藏。贴图用 **64 px/米 + 关闭 mipmap**——用 256 px 时 1.4 px 的细线会被 mipmap 平均到几乎不可见（这是调这个功能时踩的坑）。
- 落点指示：拖动时画"松手后落在哪"的轮廓（青蓝，被挡为红）。**不要做"高亮网格单元"**——网格是 1 m、吸附是 10 mm，两者不同刻度，高亮格子会误导。落点由 `predictLanding()` 复现松手逻辑，且松手直接采用该结果（`dragFixture.landing`），保证所见即所得；回归里有"预测与实际一致（<2 cm）"的断言。
- 整组拖动时另画整组包围框（4 条贴地细条）；单件中心点标记会被柜体自身遮住，所以落点用轮廓而不是点。
- 复用：编辑器可导出/导入布局 JSON（`{store, version, fixtures:[{componentId,left,front,rot}]}`），导入按组件 ID 重建，原位置被占用时落到附近空位——这是跨门店复用同一套摆位的机制。
- 多门店：门店名一律取 `state.storeName`（来自 URL 路径），页面标题随之更新。门店专属外观已进数据：`layout.shopTitle`（text / glyphWidth / gap / color）与 `layout.storage`（wallHeight / curtainHeight），缺省时回退到原值。
- 招牌、小仓库、岛台、外壳已各自成模块：`structure/shopSign.ts`（门头墙垛 + 招牌板 + 文字画布 + 品牌 logo 落点）、`structure/storage.ts`（地坪 + 三面墙 + 顶杆 + 布帘）、`structure/island.ts`（三层台面 + 门板 + 编号）、`structure/shell.ts`（地坪、墙基、天花、墙面、挂袋、吊牌、射灯、总高标注）。尺寸、标高、配色全部取自 `layout.*` 与 `stores` 数据，缺省回退到原值；实测改宽高后招牌与布帘按比例变化。
- **品牌 logo 是资源文件**：`src/assets/brand-logo.png`（由 `import` 拿 URL），不再以 17.8 KB base64 内联在场景源码里。`brandLogo.onload` 仍负责裁边、换底色并画到招牌画布/冷柜/主题墙。
- 组件之间只通过参数交换：招牌把 `signArt / signTexture / signPixelsPerMeter / titleStart` 交给场景画品牌 logo，小仓库把 `storageFront / storageWallHeight` 交给左墙分段。新增结构照此办理，不要把场景闭包直接带进模块。
- 新增门店若要不同结构，先把它参数化进 `layout`，不要复制渲染器——每个门店目录带一份 2422 行副本正是这次重构要消除的问题。
- 保存：写入 SQLite 草稿的 `fixtures`，并重建该门店的 `component_usage`；发布仍在首页完成。
- 落盘：草稿只在浏览器 `localStorage`（键 `changsha-store:database-draft`），**不会自动改项目里的 sqlite**。本地开发可用编辑器里的「写入项目数据库」，经 Vite 中间件 `POST /__write-database` 写回 `data/store-design.sqlite`（仅 `apply: 'serve'`，校验 SQLite 魔数与最小体积）；生产构建没有这条通道。写回前会先固化当前布局，避免把旧草稿写进文件。
- 验收：`npm run build` 加 `./tests/regression/run.sh`（八套断言：交互七套 + 页面冒烟，见 `tests/regression/README.md`）。改动选中、拖动或碰撞代码后必须全套重跑——这类重构曾三次误删依赖函数（`setSelectionTint`、`alignToGuides`、`lastBlocker`），导致选中与拖动整体失效，而构建始终通过。

## 新增门店需要什么（当前实现）

**代码里不再有具体门店的坐标**：墙线 `WALL` 与原点 `ORIGIN` 由 `layout.footprint` 推导（`planFrame(storeData)`，见 `src/render/store/editor/layoutMath.ts`），所有模块共用这一份来源。

新增一家店 = 插数据，不需要改代码、不需要新目录：

| 步骤 | 内容 |
| --- | --- |
| 1 | `stores` 插一行：`name` + `layout` JSON |
| 2 | `fixtures` 插该店构件：最小 `{id, componentId, x, y}`；`name/w/d/height/kind/底标高/是否碰撞` 由 `components` 表推导 |
| 3 | 重建快照：`node scripts/build-data-snapshot.mjs`（dev/build 会自动跑） |

`layout` 必填键：`scale`、`footprint`、`roomHeight`、`storefront`、`rearBoundary`、`partitionThickness`、`cabinets`、`tracks`、`signSize`；`signs`/`points` 可为空数组。`footprint` 前 4 点是矩形，第 5、6 点（`step`/`streetLeft`）是可选的 L 形缺口，矩形门店只给 4 点即可（代码会退化为 `frontLeft`）。

门店专属外观与陈列（缺省则跳过，不写死默认坐标）：

| 位置 | 字段 | 说明 |
| --- | --- | --- |
| `layout.island` | `referenceSize` / `outline` / `tiers` / `stepInsetM?` | 三层岛台；没有 `08` 构件或没有该字段时按普通矩形画 |
| `layout.wallDisplay` | `rows / cols / wallX / shelfX / shelfCenterY / shelfWidth / shelfDepth / rowPitch / colStart / colPitch` | 右墙挂袋阵列；缺省不画 |
| `layout.tracks` | 原有 `xs/start/length/firstLamp/pitch/count/drop`，加 `rods[]` / `aim{nearLeft,nearRight}` / `wash{left[],right[]}` | 射灯吊杆、瞄准点、洗墙灯索引 |
| `layout.sign.pillars` | `[[x,y,w,d,高]…]` | 门头墙垛；缺省不画 |
| `layout.storage.labelAt` / `labelHeight` | `[x,y]` / 米 | 平面「小仓库」标注位置与标高 |
| `layout.storefront.labelHeight` | 米 | 「卷帘门」标注标高；缺省不画 |

`planDrawing` 里岛台净距、小仓库图形等都按「构件是否存在」逐条判断：新店没有 `08`/`07`/`02`/`06`/`09A`/`storage` 时跳过对应标注，不会报错。

### 已组件化的"非家具"对象

两个原本画死在代码里的东西现在都是普通构件（`components` 表有行、`fixtures` 有摆位、组件库有卡片）：

| 组件 | kind | 说明 |
| --- | --- | --- |
| 临街招牌 | `shop-sign` | 招牌板 + 画布文字。**文字与配色仍取门店级数据**（`layout.shopTitle` / `layout.sign.boardColor`），所以同一块招牌换到别的门店会自动换店名；位置与尺寸由 fixture 决定，可在 3D 里拖动缩放。门头两侧**墙垛仍是结构**（`structure/shopSign.ts` 的 `createSignPillars`，由 `layout.sign.pillars` 驱动）——墙垛是建筑实体，不是可摆家具。 |
| 礼品盒 | `gift-box` | 盒体 + 盒盖。原先在"04 挂腊肉架"的抽屉里画死 4 个，现在是 4 条独立 fixture，可单独摆放/删除。 |

- **fixture 可以覆盖底标高**：`resolveFixture` 现在是 `item.baseElevation ?? component.baseElevation ?? 0`。礼品盒放在 2.15 m 的挂架顶、也能放在 0.9 m 的台面，这属于"这次摆放"而不是组件定义。之前只认组件值，所以盒子会掉到地上。
- 品牌 logo 仍画在招牌画布上：`shopSignBoard` 返回 `{art, texture, pixelsPerMeter, titleStart, canvas}`，场景通过 `setSignBoardParts` 接到后叠 logo；没摆放招牌时跳过（不报错）。
- 冷柜/墙面标签要读"招牌标题字体"，现在用独立的字体上下文（`titleFontArt`），不再依赖招牌是否存在。
- `layout.sign` 里只剩仍在用的字段（`boardColor` / `borderColor` / `pillarColor` / `pillars` / `pillarInfo`）；尺寸与位置那 8 个字段已随组件化删除，别再往那里加。
- 回归里的基线计数集中在 `01` / `02` 顶部的 `BASE_FIXTURES` / `BASE_CATALOG`，改数据时同步这两个数（当前 27 / 17）。

## 平面图与 3D 必须完全一致（不变量）

两者读的是**同一份** `storeData.fixtures`（同为 `loadDesign` 的输出，含草稿补丁），所以任何一边改绘制都要保证另一边等价：

| 维度 | 约定 |
| --- | --- |
| 尺寸来源 | 都走 `resolveFixture`（组件标准规格 + 门店覆盖），不要在平面图里另算 |
| 已删除构件 | `item.removed === true` 的两边都不画（3D 由 `pruneRemovedFixtures` 处理，平面在循环开头 `continue`） |
| 旋转 | 3D 是 `group.rotation.y = rot`（**绕构件中心、在世界坐标里**）。平面不能直接 `rotate(deg)`：`scale.x ≠ scale.y`（约 3.93 / 3.73 mm）会让形状错切约 5%。平面用 `matrix(a b c d e f)` 精确复现「平面→世界→旋转→平面」：`a=cos, b=-(sy/sx)sin, c=(sx/sy)sin, d=cos`，平移量保证中心不动。已用脚本验证：平面里角点的实际坐标与解析投影逐位相同（误差 < 0.01）。 |
| 岛台 08 | 分层轮廓同样在旋转组内，不要再单独乘角度 |

改平面绘制后建议这样验：把某个不参与碰撞的构件设成 30°，对比「平面里该构件角点坐标」与「世界旋转后再投影」的解析值；只看截图容易看错方向。

### 分层平面图（平面页）

平面图上方有一排「分层」按钮，按**构件的离地高度**（`baseElevation`）分组：`全部叠加`（默认）+ 每个出现的底标高一层。选中某层时，其它层的构件以 16% 不透明度**淡显保留位置**（方便对照上下关系），并且不吃点击。

- 分层依据来自数据，不写死阈值：`levels` 由 `storeData.fixtures` 的 `baseElevation` 去重排序得出；换门店或改上墙高度，按钮自动跟着变。本店实测为 `落地 20 件 / 离地 0.23 m 1 件 / 0.70 m 2 件（05A、06A 上层贴墙浅柜）/ 0.84 m 1 件`。
- 实现：每个构件都包一层带 `data-level` 的 `<g>`（旋转矩阵也挂在这层），切换时给非本层加 `.plan-ghost`。
- **局限要说清**：2D 平面只能表达"哪个高度上有东西、占多大平面"，表达不了"上柜离地 0.70 m、高 1.45 m、与天花还剩多少"。要看垂直关系需要剖面图（剖切看高度）或立面图（每面墙从下到上怎么排），这两项还没做。

## 设计系统（所有页面共用）

**先改 token，再改页面。** 以前五个页面各写一套 `body / main / h1 / button`，绿和米色有四种取值（#254b3c / #315b4e / #20382e / #203b31），所以"看着像一个站、又不像一套设计"。现在收敛到 `src/styles/base.css`。

| 文件 | 职责 |
| --- | --- |
| `src/styles/base.css` | **唯一的全局层**：token、重置、排版、按钮/表单/卡片/弹窗/标签的基线、`.page*` 与 `.page-header*` 骨架、`prefers-reduced-motion` |
| `src/styles/{home,catalog,products,model-page,plan,editor}.css` | 只放各页版式（网格、画布、图纸、编辑面板），**不再写 body/main/h1/button 这类全局规则** |

- 加载顺序：`src/App.ts` 第一行 `import './styles/base.css'`，页面样式随后按需加载，保证 token 先就位。
- **界面只用中性黑白灰**：`--ink` 近黑、`--ink-2/3` 灰、`--paper`/`--surface` 白与极浅灰、`--brand` 就是黑色（主按钮与选中态）。**绿色不属于界面**——它是「店铺配色」（`finish_presets` / 3D 场景的材质色），跑到标题、按钮或选中态上会让人以为整站被店铺主题染色。`--clay` 只用于危险/错误提示这类语义色。
- 风格方向：克制的编辑风。标题用 `--font-serif`（Songti SC / Source Han Serif，本地字体、零下载）与正文 `--font-sans` 形成对比，靠字阶与留白建立层次，不靠颜色。不要为此引入网络字体。
- 平面图 SVG 里的文字（标注、图例说明）也用近黑/中性灰；图纸自身的柜体填充、线框可以保留各自的颜色——那是图纸内容，不是界面文字。
- 版心：内容页 `.page`（`--measure: 74rem`）、工具页 `.page page--wide`、3D 舞台 `.page page--wide page--stage`（`min-height:100svh` + flex，让视口吃掉整屏高度）。
- 头部只有两种形态：内容页 `.page-header`（品牌字 + h1 + `.lede` + `.crumbs`）、工具页 `.page-header.page-header--compact`（`.crumbs` 独占一行，h1 与 `.lede` 同排）。返回/切换入口一律用 `.crumbs`，不要再各写 `.home-link`。
- 按钮：基础样式就是全局 `button`（所以命令式与 React 生成的按钮自动一致）；选中/按下用 `button[aria-pressed="true"]` 或 `.btn--primary`（实心墨绿）；危险操作用 `.btn--danger`。**不要给单个页面另起一套按钮配色。**
- 间距用 8pt 节奏（`--sp-1..8`），圆角 `--r-sm/md/lg`，抬升 `--shadow-1..3`；颜色一律 `var(--…)`，页面 CSS 里不写十六进制。
- 无障碍：全局 `:focus-visible` 焦点环（2px `--focus`）；触控按钮 ≥36px（手机端 ≥40px）；`prefers-reduced-motion` 下关掉动画。
- 回归：第 8 套断言各页头部/.filters/卡片/缩略图存在；改版式后必须跑。**第 9 套截图哈希包含页面外壳，改版式一定会变**，需要在文件头记录"哪次改版、为什么变"，并附第 10 套（纯画布）作为"渲染没变"的证据——本次 `50e260c2 → 6abc5a7a`，第 10 套仍为 `6e164d42`。

## 数据归属（长期约定）

**业务数据一律进 SQLite，不写在 JS 里。** 新增任何"会被修改、会随门店变化、需要发布"的内容，先建表再写代码，不要在源文件里加数组或常量表。

| 内容 | 现状 |
| --- | --- |
| 门店、构件、摆位、用量、配色方案、商品清单 | 已在 `data/store-design.sqlite`（`stores` / `components` / `fixtures` / `component_usage` / `finish_presets` / `products`） |
| 门店专属外观：招牌文字与尺寸、小仓库墙高、配色 | 已在 `stores.layout` 的 `shopTitle` / `sign` / `storage` 字段 |
| 组件语义：底标高、是否参与碰撞、是否墙面饰面 | 已在 `components` 表的 `base_elevation` / `collision` / `wall_finish` 列 |
| 门店几何基准：墙线、坐标原点 | 由 `layout.footprint` 推导，不存也不写死 |
| 商品清单（原产品清单文件） | 已迁到 `products` 表；页面经 `loadProducts()` 读取 |

### 只读快照与草稿（首屏优化，都不是数据来源）

**快照按用途拆成独立文件**：打开一家店只下载「这家店的数据 + 该页真正需要的公共定义」，不会下别家店的。

| 文件 | 内容 | 谁需要 |
| --- | --- | --- |
| `snapshot/index.json` | 门店清单（名称 + 分片名）、`dbHash` | 所有页面（约 130 字节） |
| `snapshot/store-<n>.json` | 该店 `layout` + `fixtures` | 只有打开这家店时（约 8KB） |
| `snapshot/components.json` | 组件定义（解析标准规格要用） | 任何门店页、组件库 |
| `snapshot/presets.json` | 配色方案 | 只有模型页（`loadDesign` 的 `presets: true`） |
| `snapshot/products.json` | 商品清单 | 只有产品库 |
| `snapshot/usage.json` | 跨店用量（组件用在哪些门店） | 只有组件库 |

- 生成：`node scripts/build-data-snapshot.mjs`；已接进 `vite.config.js`（dev 启动、`vite build`、写回数据库之后都会重跑）。目录在 `.gitignore` 里，**不要手改、不要提交**。
- **JSON 必须各自成文件**：`vite.config.js` 里 `assetsInlineLimit` 对 `.json` 返回 false，否则小于 4KB 的分片会被内联成 data URI 塞进 JS 包，等于"不用也下载"，拆分就白做了。
- 分片文件名运行期才知道，用 `import.meta.glob('../../data/snapshot/*.json', {query:'?url', import:'default'})` 取打包后的 URL。
- `loadDesign(storeName, {presets, usage})` 控制要不要附带公共定义：平面图传 `{presets: false}`（省 3.5KB），组件库不传 `storeName` 时自动只要 `usage`。
- 实测（生产构建、禁用缓存）：开原店只下 `store-2.json`、开 B 店只下 `store-1.json`，互不下载；模型页数据总量约 6KB（gzip）。
- 仍然每页都要下的公共件是 `index` + `components`（组件定义是解析构件的必需品），随组件库规模增长、与门店数无关。

**草稿是增量 JSON（v2），不再是整库 base64**：

```json
{"version": 2, "dbHash": "…", "stores": {"店名": {"fixtures": [...]}},
 "componentStyles": {"组件ID": {...}}, "presets": [...]}
```

- 键仍是 `changsha-store:database-draft`；`version !== 2` 的旧整库草稿读出来当作没有（旧的会占库体积的 2.7 倍，约 1MB 就撑爆 localStorage）。
- 保存只写 JSON，**不加载 wasm**；实测一次保存 4,008 字符（旧格式同场景 196,632 字符）。
- 只有「写入项目数据库」和「发布」需要整库：`materializeDatabase()` 把 sqlite + 草稿增量落成一份完整字节，这时才加载 sql.js。
- `dbHash` 对不上（快照重建过）时，保存会抛「已有草稿基于旧版数据库」，先在首页丢弃草稿。

组件语义也进了库：`components` 表的 `base_elevation`、`collision`、`wall_finish` 三列。`fixtureResolver.ts` 把它们挂到 fixture 上，碰撞与高度判断读字段，**不再按 `kind` 字符串在代码里枚举**。新增组件类型只加数据，不用改判断逻辑。

仍留在代码里、**不按数据处理**的两类：

- 计算规则与容差：吸附步长、碰撞容差、通道建议宽度。这些是算法参数，改动会同时改变行为，不适合让数据决定。
- 配色角色的词表（`colorScheme.ts` 的 `finishRoles` / `finishFields`）：角色名与默认色和渲染代码里的材质映射一一对应，加角色必须有对应渲染支持，否则会多出一个点了没反应的空选项。它是「渲染能力清单」而不是业务数据，故留在代码；用户实际的配色值在 `finish_presets` 表。

门店几何不再有写死的兜底：`WALL`（墙线）与 `ORIGIN`（坐标原点）由 `layout.footprint` 推导——墙线取轮廓包围盒，原点取包围盒中心。换门店自动适配，不存在"用了别家店坐标"的风险。

改表结构时同步更新：`src/data/readData.ts` 的读写函数、发布流程（发布整份 sqlite，无需额外配置）、以及第 8 套冒烟回归。

## 语言与类型（TypeScript）

**src/ 全部为 TypeScript**：含 JSX 用 `.tsx`，其余用 `.ts`，不再有 `.js/.jsx`。类型定义集中在 `src/types.ts`（`StoreData` / `StoreLayout` / `Fixture` / `ComponentRecord` / `ModelState` / `ModelControls` 等，都对应真实表结构与真实返回值）。

- 新增文件一律 `.ts` / `.tsx`；`index.html` 入口指向 `src/App.ts`。
- 相对导入**不带扩展名**（`from '../data/readData'`），由 bundler 解析；不要写 `.js` 后缀。
- 类型检查：`npm run typecheck`（`tsc --noEmit`）。`npm run build` 走 Vite，不做类型检查，所以**构建通过不代表类型正确**。
- **`npm run typecheck` 已归零**（从 221 逐步收敛到 0）。`npm run lint` 0 error（3 条 warning 均为 hooks 依赖提示）、`npm run build` 通过、八套回归 **114 项**全过。
- **截图哈希基准 `50e260c2`**：模型页 overview 整页 PNG（1440×1000、DPR 1、WebGL 2/WebGPU 实际后端下的无头 Chrome），sha256 前 8 位。用 `tests/regression/09-screenshot-hash.mjs` 复现（需先起 dev server 与无头 Chrome），改动结构/材质后必须与基准一致。
- **组件化阶段 1、2 已完成**：`mountModelCanvas` 支持 `children`；`src/render/store/components/Fixture.tsx` 的 `FixtureView` 接管 22 个柜体，门头/小仓库（无 componentId）仍走命令式路径。截图哈希与迁移前逐像素一致。
- **组件化柜体挂载后必做三件事**（少一件都会静默出错）：`applyFinishPalette()`（否则不着色，看起来像整体色偏）、`applyShadowFlags()`（否则不投影）、`publishFixtures(false)`（否则不进构件列表）。
- 柜体挂在 `fixtureLayer`（场景中「原先画柜体」的位置）而不是直接挂 scene，保持透明材质的混合次序。
- **结构组件化用 `<StructureView>`**（`src/render/store/components/Structure.tsx`）：`build(parent)` 里仍调现有工厂（把 `scene` 参数换成层级 Group 即可），组件只管构建时机与挂载。
- **小仓库已组件化**：墙体需要的 `storageFront / storageWallHeight` 改为直接从 `fixture('storage')` 与 `layout.storage` 计算，不再依赖组件返回值。
- **招牌尚未组件化**：它的 `signArt` 供抽屉读字体、品牌 logo 在图片 `onload` 后画到招牌画布上；组件化后存在竞态（`signParts` 可能还是 null，logo 静默不画，实测差 2937 像素）。修法是抽出 `paintLogo()` 并在招牌构建后按 `brandLogo.complete` 补跑。
- **岛台已组件化**：`src/render/store/structure/island.ts` 的 `createIsland({...})` 把三层台面、门板与编号画进传入的 `layer`，`wrap` 回调仍调用场景的 `wrapFixture()`，因此拖动/选中/旋转与组件库预览行为不变。
- **结构组件挂载后必须补 `applyFinishPalette()`**，且**预览模式也要补**：岛台在 R3F 挂载后才建材质，旧的「仅非预览补跑」会让组件库预览里的岛台拿不到配色预设（实测整块偏暗，差 6203 字节）。现在 `redraw` 里无条件跑一次（幂等），`applyShadowFlags()`/`publishFixtures()` 仍只在非预览跑。
- **外壳已抽成模块（不是 `<StructureView>`）**：`structure/shell.ts` 的 `createShell({...})` 在场景里同步调用，返回 `ceiling / leftWall / rightWall / productSigns / trackLights / heightGuide` 供图层开关使用。没走组件化是因为这些组在构建后立刻被 `setLayer` 与拾取引用，异步挂载只会多一层时序依赖。
- **阶段 4a 已完成**：保留中央 raycast 拾取（已验证稳定），场景提供 `controls.actions.subscribeFixture(id, {onHover, onSelect})`，`FixtureView` 订阅后持有自己的局部状态。要给某个柜体加独立交互，只需改 `FixtureView`，不必碰中央状态机。实测派发与退订都正确。
- **阶段 4b（拖动状态机迁进组件）评估后不做**：`dragFixture` 依赖 `fixtureSnapshot()`、多选整组、落点/参考线指示器、网格模式与画布 `setPointerCapture`，是全局状态；塞进单柜组件只会更难推理。R3F 的 `onPointerDown` 也不派发给命令式挂进 `fixtureLayer` 的对象，改用 `<primitive>` 会破坏渲染顺序。**拖动逻辑留在场景层，组件的 React 边界止于「构建 + 挂载 + 交互订阅」。**
- 至此组件化迁移收尾：柜体全部组件化（阶段 1、2）、单柜交互入口（4a）已交付；阶段 3、4b 有明确的不做理由。
- 继续收敛的顺序：`planDrawing.ts` → `editor/*` → `structure/*` → 最后 `storeScene.ts`（建议按绘制函数逐个加类型，一次一个函数并跑回归）。**不要**用整文件 `@ts-nocheck` 或全量 `as any` 制造零错误。
- **不接受**用整文件 `// @ts-nocheck` 或全量 `as any` 制造"零错误"假象；宁可保留错误并逐步收敛。

## 工程规范（对齐参考项目）

**强制性要求：项目规范、开发规范、目录规范、代码规范，都必须对照「React 与 React Three Fiber 开发参考」章节列出的三个项目来制定与更新。** 新增任何规范条目、调整目录结构、引入工具链之前，先读该章节并按对应项目核实做法，写明「采纳 / 不采纳及理由」，不要凭印象定规则。

规范基线取自这三个项目：

| 项目 | 采纳情况 |
| --- | --- |
| [Home_View](https://github.com/lohith9/Home_View) | **采纳**其 `eslint.config.js` 结构：flat config + `@eslint/js` recommended + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh`；`no-unused-vars` 放行大写开头标识符 |
| [interior-designer](https://github.com/AakashSanganiNeu/interior-designer) | **采纳**其 `.prettierrc`（singleQuote、printWidth 110、trailingComma all）与 **TypeScript**；迁移已完成结构层，`tsc --noEmit` 待收敛（见「语言与类型」） |
| [pmndrs/react-three-examples](https://github.com/pmndrs/react-three-examples) | 作为 R3F/WebGPU 用法参考，不采纳其示例级目录结构 |

命令：`npm run lint`、`npm run format`、`npm run check`（lint + build）。

- **提交前跑 `npm run lint`**：ESLint 引入当天就抓到两个真 bug——`ComponentDetail.jsx` 缺 `useRef`/`previewUrl` 导入、`InlinePreview.jsx` 缺 `useState`/`previewUrl` 导入，两者都会在用户点开组件详情或交互预览时崩溃，而当时 112 项回归全绿（没有用例点进去）。第 8 套已补这条覆盖。
- Prettier 只对新代码或改动到的文件执行（`npm run format`），**不做全量重排**：46 个存量文件一次性重排会淹没真实改动，且 CSS 重排需重新验证视觉。等文件有实质修改时顺带格式化。
- 规则豁免仅限：`src/pages/**`、`src/entry/**`、`src/App.js`、`src/components/ModelCanvas.tsx` 关闭 `react-refresh/only-export-components`（它们自己调 `createRoot` 或导出挂载函数，不是纯组件模块）。

## src 目录约定

`src/` 按职责分目录，不再平铺。这套分层对齐 [interior-designer](https://github.com/AakashSanganiNeu/interior-designer) 的 `components/ models/ state/ styles/ utils/` 与 [Home_View](https://github.com/lohith9/Home_View) 的 `components/ pages/ store/ engine/ hooks/`：

```
src/
  pages/        Home · ModelPage · PlanPage · Catalog（每个 Vite 入口一个页面，只做布局与状态绑定）
  components/   ModelCanvas（R3F 画布）
    editor/     编辑器面板：LayoutEditor · FinishPresetEditor · SpatialAnchors
    catalog/    组件库卡片与详情：Card（静态规格块）· ComponentDetail（弹窗里的 3D）
  state/        modelControls（模型页状态容器，页面与场景通过它交换状态）
  styles/       每个页面或组件模块一份 CSS，由对应模块 import
  lib/          跨模块工具：dev-guard、previewUrls（预览页地址与尺寸文本）
  entry/        单入口分发后的页面入口：model（3D）、plan（平面）
  render/       Three.js 层：browserEntry、enhancement、spatialAnchors
    store/      storeScene、planDrawing、storeLayoutGeometry、editor/、structure/、components/
  domain/       领域绘制：components/（柜体、设备、墙面、样式、解析）、products/（商品模型与选项）
  data/         读取数据（sql.js 加载、草稿、发布）、配色方案、vendor/sql-wasm

data/store-design.sqlite   ← 仓库根，唯一的数据库文件
```

- 新增页面放 `pages/`，新增面板或画布组件放 `components/`（编辑器相关进 `components/editor/`），状态容器放 `state/`，样式放 `styles/`。不要在 `src/` 根目录再加业务文件。
- 扩展名按内容定：**含 JSX 的用 `.tsx`，其余用 `.ts`**。`src/App.ts` 只做动态 import 分发、不含 JSX，所以是 `.ts`；页面与组件都是 `.tsx`。
- 单文件职责：页面只做布局与状态绑定；交互逻辑放组件；状态与动作放 `state/`。`ModelPage.jsx` 曾把状态容器、三个面板和页面写在同一个 500 行文件里，`Catalog.jsx` 曾同时装着缩略图引擎和三个组件，均已按此拆分。
- 改目录或改样式后必须跑第 8 套「页面冒烟」：模型页回归全过也可能别的页面已经白屏。
- 跨目录引用注意相对深度：`pages/**`、`components/**`、`domain/**` 引用 `data/` 都是 `../../`，`components/*/**` 与 `render/store/**` 是 `../../../`，`render/store/editor/**` 是 `../../../../`。
- 门店相关页面不再按门店分目录：样式与逻辑共用一份，差异全部来自 SQLite。加门店只插数据，不要新建目录。
- 业务数据不写进 JS：商品清单已从早期的产品清单文件迁入 `products` 表，页面用 `loadProducts()` 读；以后新增同类数据照此办理（见「数据归属」）。
- **数据库放仓库根的 `data/store-design.sqlite`**，代码与运行时（`readData.ts`、`colorScheme.ts`、`vendor/sql-wasm`）在 `src/data/`。理由：这份 sqlite 是会被每次发布改写的二进制数据，放在 `src/` 会让源码目录出现二进制 diff。它由 `new URL('../../data/store-design.sqlite', import.meta.url)` 引用，构建时仍作为哈希资源产出（`dist/assets/store-design-*.sqlite`）。
- 改数据位置时**三处必须同步**：`src/data/readData.ts` 的 fetch、发布流程的仓库路径（当前 `data/store-design.sqlite`）、`vite.config.js` 写回中间件。（`src/lib/thumbnails.ts` 已随列表卡片去 3D 一并删除，不再有第四处缓存键。）

## React 与 React Three Fiber 开发参考

后续 React 开发须先对照以下三个项目，按功能参考其结构，并在涉及 3D 的改动中核对当前 Three.js 与 R3F 版本。

| 参考项目 | 应用范围 |
| --- | --- |
| [interior-designer](https://github.com/AakashSanganiNeu/interior-designer) | 平面设计、组件检查面板和 3D 视图的组织方式。页面与场景逻辑分别维护，3D 按需加载。 |
| [Home_View](https://github.com/lohith9/Home_View) | 平面图和 3D 共用一份设计数据，界面状态与门店设计数据分开。SQLite 是门店数据来源。 |
| [pmndrs/react-three-examples](https://github.com/pmndrs/react-three-examples) | R3F 场景组件、WebGPU 与 TSL 后期处理、按需渲染和 Pages 子路径部署。核对示例 API 与本项目安装版本。 |

- 页面和表单由 React 管理。`src/pages/ModelPage.tsx` 与 `src/state/modelControls.ts` 通过状态和动作接口管理视角、配色、图层、写实增强、布局编辑（选中与多选、对齐、撤销、数值定位）及工具栏提示。场景需要更新店内总高等标签时，走同一状态接口，避免用 DOM 查询或直接修改 React 管理的节点。
- 缩略图与快照一样是**派生产物**：数据是唯一来源，图片只是它的静态投影。两者都在 `.gitignore` 之外（缩略图要提交，快照不提交），因为 CI 里没有浏览器。
- `src/components/ModelCanvas.tsx` 负责 R3F 画布和按需绘制。Three.js 模块负责几何、材质、相机拖动、缩放与拾取。相机拖动和逐帧数据留在渲染层。保留 WebGPU 优先和 DPR 上限 2。
- **列表页不加载 3D，但要有缩略图**：卡片显示**预生成的静态 WebP**（`data/thumbnails/`），不是实时渲染。3D 只在「点开卡片后的详情弹窗」里渲染，一次只跑一个上下文——几十张卡各开一个 WebGPU 设备代价过高。
- 缩略图由 `node scripts/build-thumbnails.mjs`（`npm run thumbnails`）生成：用无头 Chrome 打开现成的预览页截图（门店 `&store-preview`、组件 `&component-preview=<id>`、商品 `&product-preview=<id>`），640×400 WebP，26 张共约 120KB。
  - **改完数据要重跑**，否则卡片还是旧图；`--only stores|components|products` 可只生成一类（不会误删其它类）。
  - 只有 4 个商品有 3D 模型（`productModelOptions.ts` 的 `modelIds`），其余 6 个没有可截的东西，卡片回退成文字块——这是刻意的，不要给它们伪造图片。
  - 图片**要提交进仓库**：构建时通过 `import.meta.glob('../../data/thumbnails/*.webp', {query:'?url'})` 取哈希后的 URL，CI 里没有浏览器可生成。
- 组件详情用 iframe 打开 `?page=model&store=<店>&component-preview=<组件ID>`，详情里可拖动旋转、调配色；首页与列表页现在没有任何 iframe/canvas。
- 保留 SQLite 读取、草稿保存与发布流程（含 `fixtures` 与 `component_usage` 的草稿写入）。涉及共享场景或布局时，验收完整模型、平面图、首页列表入口、组件库/产品库卡片（应为静态、无 3D）、以及详情弹窗里的 3D 预览。分别记录构建和浏览器实测结果。

## 风格材质 JSON 到 R3F

涉及门店风格、PBR 饰面或对应场景实现时，按 [门店风格与 R3F 场景技能](.claude/skills/store-style-to-r3f/SKILL.md) 执行。先参考 [liuqing0224/interior-design-skills](https://github.com/liuqing0224/interior-design-skills) 的 `interior-concept` 与 `interior-finishes`，按 [风格材质 schema](.claude/skills/store-style-to-r3f/style.schema.json) 输出 JSON。再使用项目内的 [CloudAI-X R3F 技能](.claude/skills/threejs-react-three-fiber/SKILL.md) 生成或更新直接消费该 JSON 的场景组件。可单独要求方案或完整实现，生成过程遵守现有布局、渲染和预览约定。

配色方案保存于 SQLite 的 `finish_presets` 表。模型页可导出、导入预览和保存配色 JSON。保存沿用现有 SQLite 草稿，首页发布整份数据库。导入配置可覆盖已登记角色的颜色和 PBR 参数，省略的参数使用场景默认值。现有贴图由场景管理。
