# 门店场景组件化迁移方案

目标：把 `src/render/store/storeScene.ts`（2350 行命令式 Three.js）改为 R3F 声明式组件，
让每个柜子成为独立组件，支持单柜交互与运行时增删。

## 现状与接缝（已勘测）

| 位置 | 作用 | 迁移用途 |
| --- | --- | --- |
| `drawCatalogFixtures([f])` | 把**一个**柜体画进场景 | 组件的几何构建入口 |
| `wrapFixture(f)` | 把散落 mesh 收进 group，登记 `fixtureGroups` | 组件的挂载逻辑 |
| `drawFixturesIndividually(fixtures)`（约 484 行） | 循环「画一个 + 包一层」 | **替换点**：改为 `<Fixture>` 列表 |
| `mountModelCanvas({scene, ...})` | 创建 R3F root，目前只渲染 `<StoreFrame>`（返回 null） | 需支持 `children`，把组件树挂进去 |

关键顺序问题：现在流程是「先命令式建完场景 → 再交给 R3F」。改成组件化后，
fixtures 的构建必须发生在 R3F 渲染阶段，所以 `mountModelCanvas` 要接受组件树，
且绘制函数要能从组件内部调用（而不是在 `renderStoreModel` 顶层执行）。

## 目标结构

```tsx
// src/render/store/storeScene.tsx
<StoreScene>
  <Shell />                       {/* 地面、墙、天花 */}
  {fixtures.map(f => <Fixture key={f.id} data={f} />)}
  <Storefront />                  {/* 招牌 */}
  <Storage />                     {/* 小仓库 */}
</StoreScene>
```

```tsx
// src/render/store/components/Fixture.tsx
export function Fixture({data}: {data: Fixture}) {
  const group = useMemo(() => buildFixtureGroup(data), [data.id, data.rot]);
  const [hovered, setHovered] = useState(false);
  useEffect(() => { fixtureGroups.set(data, group); return () => fixtureGroups.delete(data); }, []);
  return <primitive object={group} onPointerOver={...} onPointerOut={...} />;
}
```

`buildFixtureGroup` 内部仍调用现有 drawer —— **几何代码一行不改**，只是换宿主。

## 分阶段（每阶段结束场景都可用）

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 0 | 清 `storeScene.ts` 的 TS 错误 | ✅ **已完成**：typecheck 221 → 0 |
| 1 | `mountModelCanvas` 支持 `children`；`<FixtureView>` 接管 **side-table（4 个实例）** | ✅ **已完成**：`mountModelCanvas` 已支持 children、`src/render/store/components/Fixture.tsx` 已建立、截图哈希与阶段 0 完全一致 + 回归全过 |
| 2 | 其余柜体逐批迁 | ✅ **已完成**：除岛台外 22 个柜体全部由 `<FixtureView>` 接管，截图哈希与阶段 0 完全一致 |
| 3 | 结构组件化 | 🟡 **部分完成**：小仓库与岛台已组件化（`<StructureView>`，截图逐像素一致）；招牌/墙体/天花板未做（见下） |
| 4a | 每个 `<FixtureView>` 订阅自己的 hover/select 事件，持有局部状态 | ✅ **已完成**：订阅探针实测派发 `select:true / hover:true / hover:false`，退订后不再触发；截图哈希不变 |
| 4b | 拖动状态机整体迁进组件 | ⏭️ **评估后不做**（见下） |

## 阶段 1 实战记录（踩到的三件事）

1. **组件柜体不进 `publishFixtures`**：首次发布发生在 R3F 渲染之前，`fixtureGroups` 里还没有它们 →
   在 `mountModelCanvas` 的 `redraw` 回调里补一次 `publishFixtures(false)`。
2. **柜子不投影**：阴影标志由构建后的一次遍历统一设置，组件柜体挂载更晚没被处理 →
   把该遍历抽成 `applyShadowFlags()`，挂载后再跑一次。
3. **`renderer.shadowMap.needsUpdate` 单独不够**：WebGPU 下还需紧接一次 `draw()`。
4. **配色没上到组件柜体**（阶段 2 才暴露）：`applyFinishPalette()` 在挂载前执行，
   组件柜体的材质是之后创建的，于是保持默认饰面。→ 挂载后补跑 `applyFinishPalette()`。
   这个差异**看起来像"整体色偏"**，逐像素比对能定位、肉眼很难分辨。
5. **无 componentId 的结构仍要命令式画**：门头、小仓库的几何由抽屉按 kind 画进 scene
   （不进 `catalogMeshes`），把它们一起排除会让它们从画面消失。

## 阶段 3 进展（部分完成）

**已做**：新增 `src/render/store/components/Structure.tsx` 的通用 `<StructureView>`，
小仓库已迁入——`createStorage({scene: layer})` 不改内部，组件只负责构建时机与挂载。
墙体需要的 `storageFront / storageWallHeight` 改为直接从 `fixture('storage')` 与
`layout.storage` 计算，解除了"组件返回值被命令式同步依赖"的阻塞。
截图哈希与迁移前完全一致。

**招牌为什么还没做**：招牌把 `signArt` 交给抽屉读字体，品牌 logo 又是异步图片加载后
画到招牌画布上。组件化后招牌在渲染期才创建，logo 的 `onload` 可能先于招牌存在 →
`signParts` 为 null，logo 静默不画（实测差异 2937 像素，集中在招牌板）。
修法是把 logo 绘制抽成 `paintLogo()`，在 `buildShopSign` 之后若 `brandLogo.complete`
再跑一次。这需要动那块几百行的 base64 回调，风险较高，单独一轮做。

**岛台已完成（2026-12）**：`src/render/store/structure/island.ts` 的 `createIsland()` 接管三层台面、
门板与编号，几何画进 `structure:island` 层级，`wrap` 回调仍调场景的 `wrapFixture()`。
两个坑：

1. **预览模式必须补配色**：岛台在 R3F 挂载后才建材质，`redraw` 里的 `applyFinishPalette()`
   原先只在非预览模式跑，导致组件库预览的岛台拿不到预设（整块偏暗，截图差 6203 字节）。
   现在改为无条件执行（幂等），阴影与发布仍只在非预览跑。
2. **饰面登记要补一次**：`finishMaterials` 的 `scene.traverse` 发生在挂载前，岛台材质赶不上，
   抽成 `collectFinishMaterials(root)`，在 `buildIsland` 内对岛台层级再跑一次。

验收：整页截图哈希 `50e260c2` 不变（warm-gray）；`chestnut`/`tea` 两种配色与迁移前逐字节一致；
岛台的 `component-preview` 页与迁移前逐字节一致；回归 114 项全过。

**墙体/天花板**：无外部依赖，可直接套 `<StructureView>`，但需要各自的层级与顺序验证。

## 剩余评估（原阶段 3 结论）

招牌与小仓库虽然是独立模块，但它们的返回值被**命令式构建流程同步依赖**：

- `storage` 的 `storageFront` / `storageWallHeight` 供给左墙分段（`storeScene.ts` 约 644 行）
- `shopSign` 的 `signArt` 供给 `createCatalogDrawer` 画冷柜 logo（约 425 行）

改成渲染期组件，就必须把这两处消费者一起延后，收益却是零：两者各只有一个实例、
没有单实例状态、外观已完全由 `layout` 数据驱动。**这是"为了 React 而 React"**，
与阶段 1/2（柜体确实需要独立边界）性质不同。

墙体（Shell）同理：纯一次性几何，无交互、无状态。

## 阶段 4a 的技术前提（已勘测）

R3F 的事件只派发给**注册在它自己的实例树里**的对象。目前柜体是 `fixtureLayer.add(group)`
命令式挂进场景的，R3F 不认识它们，所以 `onPointerOver` 不会触发。三种做法：

1. 改回 `<primitive object={group}>` —— 事件可用，但 R3F 会接管父子关系，
   破坏 `fixtureLayer` 带来的渲染顺序（阶段 2 已验证顺序会影响透明材质）。
2. 让 `fixtureLayer` 本身由 R3F 渲染（`<group>`），柜体仍命令式加入 —— 事件仍不生效
   （R3F 只对自己的 JSX 子节点派发）。
3. **推荐**：保留命令式拾取（`pickFixture` 的 raycast 已经工作良好、有整套回归覆盖），
   在 `FixtureView` 内用 `useEffect` 给 group 挂**自定义**事件总线：组件暴露
   `onHover / onSelect` 回调，由中央拾取器转发。这样每个柜子有独立交互入口，
   又不推翻已稳定的拾取与拖动状态机。

## 阶段 4b 为什么不做

拖动状态机天然是**全局**的。`dragFixture` 依赖：`fixtureSnapshot()`（全部柜体）、
多选集合与整组位移、落点/参考线指示器、网格模式、以及画布上的 `setPointerCapture`。

把这些塞进单个柜体组件，等于让组件持有全局状态——比现在更难推理，不是更清晰。

**组件级真正需要的部分（指针入口 + 单柜局部状态）已由阶段 4a 交付**：
`FixtureView` 订阅 `onHover / onSelect`，要加单柜独立交互只改组件。

另外，R3F 的 `onPointerDown` 只派发给它自己实例树里的对象，而柜体是命令式加进
`fixtureLayer` 的；改用 `<primitive>` 拿事件会破坏渲染顺序（阶段 2 已证明顺序影响
透明材质），拿不到净收益。

结论：拖动逻辑留在场景层（`storeScene.ts` + `编辑器/`），柜体的 React 边界止于
「构建 + 挂载 + 交互订阅」。

## 硬性约束

1. **不接受**用整文件 `@ts-nocheck` 或全量 `as any` 通过检查。
2. 每阶段必须验证：`npm run build`、`npm run lint`、`npm run typecheck`、
   `./tests/regression/run.sh`（114 项）、**以及截图哈希对比**（画面为空时回归仍会绿）。
3. 截图基准：模型页 overview 视角，迁移前哈希记录在回归文档中。
4. 混跑允许：未迁移的柜体继续走命令式路径，无需一次全换。

## 必要时回退

每阶段独立提交，出问题直接 `git revert` 该提交即可回到上一个可用状态。

## 场景文件拆分进度（2026-12）

`storeScene.ts` 2455 → 1448 行，拆出五个模块（每步都对比截图哈希 `50e260c2` 与岛台预览 `6e164d42`，并跑 114 项回归）：

| 步骤 | 产物 | 行数 | 验收 |
| --- | --- | --- | --- |
| C | `src/assets/brand-logo.png`（替掉 17.8 KB 内联 base64） | — | 哈希不变、build 产出资源 |
| A | `structure/shell.ts` `createShell()`：地坪/墙基/天花/墙面/挂袋/吊牌/射灯/总高 | 268 | 哈希不变、114 项全过 |
| B1 | `editor/selection.ts` `createSelection()`：拾取、选择集、高亮、hover 派发 | 190 | 哈希不变、114 项全过 |
| B2 | `editor/alignActions.ts` `createAlignActions()`：对齐、分布、角度与数值定位 | 235 | 哈希不变、114 项全过 |
| B3 | `editor/pointerController.ts` `createPointerController()`：指针手势、拖动状态机、键盘、缩放 | 447 | 两套哈希不变、114 项全过 |

踩到的两个坑：

1. `moveGroupBy` 同时被多选拖动使用，不能随对齐动作一起搬走，现作为依赖注入。
2. `surface = renderer.domElement` 原本声明在文件后段，选择模块在它之前初始化会 TDZ 报错，已提前到相机声明处。

### B3 实施记录（已完成）

**范围**：`surface` 的 pointerdown/move/up（含双指缩放与平移）、`drag`/`dragFixture` 状态机、`endDrag`、键盘快捷键、`zoomBy` 与滚轮，约 300 行。

**采用的解法**：场景侧插一个 `const view = {get angle(){return angle}, set angle(v){angle=v}, ...}` 访问器，
模块内把 `angle/span/elevation/focusY` 统一改写为 `view.xxx`（正则按词边界替换，避开 `pinch.span` 这类属性名）。
`draw()` / `setView()` / `saveSettings()` 一行未改。瞬时状态（`drag`、`dragFixture`、`panAxis`、`hoverAt`、
`tipTimer`、`wheelIdleTimer`）随模块走，`wheelIdleTimer` 的 `pagehide` 清理改为调 `cancelWheelTimer()`。

**做法**：新增 `editor/pointerController.ts` 的 `createPointerController({THREE, surface, camera, renderer, host, tip, view, panOffset, edit, controls, indicators, selectionApi, ...})`，
返回 `{zoomBy}`；场景把 `controls.actions.zoom` 指向它，其余监听在模块内注册。

**验收**：同样两套哈希 + 114 项回归（拖动类断言 25+21+10 项集中覆盖这段）。
