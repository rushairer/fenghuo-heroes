# fenghuo-heroes

《三国志列传：乱世群英》clean-room Web 复刻工程。

> 2026-09-17 起，项目从旧实现完全重启。`main` 不再继承旧 `v2/` 代码和旧生成资产；旧现场保存在 `archive/pre-cleanroom-reboot-2026-09-17`。

## 当前目标

目标不是做“类似三国 SLG”，而是逐项校准原作的：

- MD 逻辑画布与像素级布局节奏
- 标题 / 剧本 / 君主 / 主循环状态机
- 单数月「视察情况」与双数月「行军」交替
- 内政 / 外交 / 军事菜单结构
- 大地图自由行军、补给、截粮与攻城
- 可手动操作的单挑
- 俘虏、继位、势力灭亡、AI 与统一判定

当前主线是 **HD parity**：原作 320×224 只作为参考坐标系，浏览器以 6× 高清 backing store 起步，并根据实际显示尺寸与设备像素比自适应提升，最高 10×；同时保持原作界面几何和操作节奏。HD 模式追求高分辨率重绘，不再把固定低分辨率画布用 CSS 二次放大冒充高清。运行时普通 raster 素材还必须达到至少约 5× 的实际显示像素密度，否则自动退回 Canvas/vector 绘制。nine-slice UI 则按角/边切片本身的源像素密度验收，避免把可安全拉伸的面板误判为低清，也避免低分边框被强行放大。 当前场景代码还禁止直接 `assets.get(...)` 绕过高清门禁；战略地图地形/城池/旗帜已经固定为 vector/procedural 渲染，生产构建禁止 `assets/map/**` raster 资源重新进入；Setup 选择框、标题提示板以及单挑/攻城画面继续保留可随 backing store 原生重绘的 vector fallback。

> **地图状态警告**：当前可玩战略地图仍是迁移前的 40 节点工程脚手架，不是中文版原作 40 城地图。原作城市身份已进入独立 evidence layer；在坐标、村庄与 189 归属完成证据校准前，不得把当前地图称为 1:1。详见 `docs/MAP_MIGRATION_BLOCKER.md`。

### 防误操作约定

- 战略地图主界面的 `B` **不会退出到标题或重启游戏**。
- `B` 只在菜单、确认框和路线编辑等子状态中承担取消/返回。
- 后续如果增加“退出当前游戏”，必须使用独立确认流程，不能复用单次 B 按键。
- 已有存档时，从标题画面新开游戏需要再次确认，默认选项为返回继续。
- 部队战或攻城中可按 `P` 确认保存并返回标题；保留未结束的战斗。

## 运行

```bash
npm run dev
```

打开 `http://localhost:4173`。

键位：

- 方向键：移动 / 选择
- `Z`：MD A
- `X` / `Esc`：MD B（取消；战略地图主界面不会退出游戏）
- `C`：MD C
- `Enter`：START（部队战中执行「結束」后，仅作为手动换日的工程辅助控制；不是原版计时）
- `H`：HD / 像素预览切换

## 质量门禁

```bash
npm run check
```

该命令会执行语法检查、Node 内置测试和静态 Pages 构建。

## 视觉 QA

以下查询参数用于把页面固定到确定状态，方便人工走查和截图 diff：

- `?qa=title-splash`
- `?qa=title-menu`
- `?qa=player-count`
- `?qa=setup`
- `?qa=strategy-map`
- `?qa=city-status`
- `?qa=country-overview`
- `?qa=full-map`
- `?qa=officer-list`
- `?qa=officer-status`
- `?qa=inspection-develop`
- `?qa=inspection-welfare`
- `?qa=inspection-defense`
- `?qa=inspection-educate`
- `?qa=inspection-transfer`
- `?qa=march-compose`
- `?qa=march-officers`
- `?qa=march-route-prompt`
- `?qa=army-menu`
- `?qa=field-battle-speed`
- `?qa=field-battle-formation`
- `?qa=field-battle-formation-review`
- `?qa=field-battle-active`
- `?qa=field-battle-move`
- `?qa=siege-speed`
- `?qa=siege-formation`
- `?qa=siege-formation-review`
- `?qa=siege-month-boundary`
- `?qa=duel-weapon`
- `?qa=duel-mode`
- `?qa=duel-manual`

这些 QA 状态只固定画面入口，不改变默认玩家流程。QA 模式使用独立临时 GameStore，不会读取或覆盖正常浏览器存档。武将 QA 状态只使用仓库现有 evidence-backed 开局名册投影；行军/攻城/单挑深层页面所需的临时军队与冲突明确标记为 `qaFixture`，仅用于确定性视觉复核，不属于 parity 证据，也不会被当作 canonical 游戏数据。

## 当前可交互但暂不结算的命令

- 开发／福利／防卫：保存每月委任武将及预算，尚不执行结算；防卫的输入流程为暂定；教育：对象、投入金额和确认预览。
- 调动：武将、另一座己方城池和确认预览。
- 上述行为缺少中文版原版的完整效果与时序证据，只完成可核对的准备步骤，不扣资源、不改变武将驻城。
- 税率是已保留的配置项，但仅允许在奇数月的「内政」命令阶段修改，且不虚构税收结算。

## Parity evidence tools

构建后的静态站点提供统一入口 `tools/index.html`，集中访问：

- Canonical Map Capture
- Scenario Start-State Capture
- March Observation Capture
- Battle Movement Capture

这些工具都只生成 `verified:false` 候选；不会自动把人工抄录提升为 canonical evidence。

## 地图迁移审计

### 地图证据采集工作台

构建后的静态站点还包含 `tools/map-evidence-capture.html`。它允许加载本地原版截图，点击城市/村庄标记中心，并按截图固有尺寸转换成 evidence 坐标；所有候选默认保持 `verified:false`。工作台直接加载 canonical 40 城列表，同一城市再次点击会覆盖旧候选，并提供自动下一城、撤销、进度统计与当前 frame 标记，减少重复/漏录。

推荐流程：

```bash
npm run map:evidence:template
npm run map:evidence:merge -- batch-a.json batch-b.json --out map-evidence.merged.json
npm run map:evidence:audit -- map-evidence.merged.json
npm run map:evidence:diff -- map-evidence.compiled.json
npm run map:evidence:compile -- map-evidence.merged.json map-geometry.compiled.json --scope geometry
npm run map:evidence:compile -- map-evidence.merged.json map-evidence.compiled.json --scope full
```

其中 `audit` 负责指出缺项/冲突，`diff` 负责与仓库当前 canonical ledger 做语义差异。`geometry` scope 只要求 40 城坐标、地名异体、村庄与路线 coverage 完成。`full` scope 中的 `ownership189` 仅作为旧 map-evidence 文件的迁移兼容检查，编译产物状态为 `ready-for-legacy-map-bundle`；它不是 scenario activation 产物。生产运行时不再从 map evidence 读取城市归属。189 / 200 / 215 的 ownership、城市数值与武将配属全部由独立 scenario evidence 校准。


运行 `npm run map:report` 可以查看：

- 当前实际启用的地图 profile；
- canonical evidence ledger 是否 ready；
- 已验证 40 城坐标数量；
- 地名异体、村庄与道路网络 gate；
- 当前 scaffold 与 Chinese-ROM 目标城市 identity 的差异。

即使 geometry evidence 齐全，项目也不会自动切换 canonical 地图；仍必须显式通过 `map-activation.js` 的 activation target。地图几何启用与剧本开局是两道独立门禁：GameStore 只有在对应年份 scenario evidence 完成后才能启动 canonical 剧本。

## GitHub Pages

`main` 每次 push 会触发 CI 与 GitHub Pages 部署。

预期站点：`https://rushairer.github.io/fenghuo-heroes/`

## Clean-room 边界

本仓库不包含 ROM，不从 ROM/第三方站点抽取或重新分发原作受版权保护的图片、音乐、音效、字库、地图素材或大段文本。复刻依据公开可观察到的游戏行为、用户提供的合法参考截图/录屏，以及重新实现的原创代码与原创资源。

详见 `docs/PARITY_ROADMAP.md`、`docs/RESEARCH_LOG.md`、`docs/MARCH_PARITY_SPEC.md` 与 `docs/PARITY_INPUT_AND_MARCH.md`。


## Scenario start-state evidence

Canonical map geometry and scenario start state are independent.

The production evidence ledgers for 189 / 200 / 215 live in
`src/game/canonical-scenario-evidence.js`. Each year independently requires:

- 40-city ownership;
- 40-city gold / food / troops / development / rule / defense / training;
- complete officer-to-city placement.

Useful commands:

```bash
npm run scenario:evidence:template -- 189 scenario-189.capture.json
npm run scenario:evidence:audit -- scenario-189.capture.json --require-ownership-ready
npm run scenario:evidence:audit -- scenario-189.capture.json --require-economy-ready
npm run scenario:evidence:audit -- scenario-189.capture.json --require-officer-ready
npm run scenario:evidence:merge -- batch-a.json batch-b.json --out scenario-189.merged.json
npm run scenario:evidence:audit -- scenario-189.merged.json --require-ready
npm run scenario:evidence:compile -- scenario-189.merged.json scenario-189.compiled.json --scope full
```

The static workbench is available at `tools/scenario-evidence-capture.html`; it outputs merge-ready single-source batches while keeping every candidate `verified:false`.

See `docs/SCENARIO_EVIDENCE_CAPTURE.md` for the full workflow.

The playable scaffold still contains quarantined coordinate-derived economy values.
They are engineering placeholders only and cannot enter canonical scenario evidence.


## March evidence calibration

Current march movement values are explicit engineering baselines, not original-game claims:

- route step: 8 world units;
- one route node: 1 calendar day;
- even-month execution window: 30 days;
- enemy-army adjacency: 8 world units;
- enemy-city proximity: 24 world units.

Use the static workbench at `tools/march-evidence-capture.html` to record direct Chinese-ROM observations from a local video/image. All output remains `verified:false`.

```bash
npm run march:evidence:merge -- batch-a.json batch-b.json --out march.merged.json
npm run march:evidence:audit -- march.merged.json
npm run march:evidence:audit -- march.merged.json --require-route-step-ready
npm run march:evidence:audit -- march.merged.json --require-timing-ready
npm run march:evidence:audit -- march.merged.json --require-month-ready
npm run march:evidence:audit -- march.merged.json --require-adjacency-ready
```

The inference layer refuses inconsistent observations instead of averaging them into a guessed value. See `docs/MARCH_EVIDENCE_CAPTURE.md`.


## 2026-10-09 状态一致性与剧本门禁

- 战斗未结束时，底层拒绝其他行军部队移动、出阵、改道及村庄补给。
- 仅供工程验证的逐日行军步进继续使用临时路线时间基线，**不是原版计时公式**。
- 浏览器旧存档即使损坏或当前版本无法读取，标题画面也会明确确认后才进入可能覆盖它的新游戏。
- 写入新游戏存档时如果浏览器存储失败，内存里的原游戏恢复到原状态。
- 恢复野战／攻城时，合法冲突记录会统一恢复参战部队状态，不假设伤害或胜负。
- 小兵力城池出阵草稿先保证至少留守工程要求的 100 兵。
- 189、200、215 已共用**逐年份验证**的 canonical start-state builder 与 Setup readiness gate；由于 200／215 正式证据仍为空，生产运行时依旧无法开始这两个剧本，绝不挪用 189 数据。


## 2026-10-09 部隊戰與攻城流程

- 部隊戰「移動」已具備武將選擇與方向鍵目標指定，C 記錄命令，B 可以逐層取消；P 保存後可繼續未完成的選點。
- 目前移動目標格距是工程光標，僅保存移動意向；未經中文原版校準，不更改小隊位置、不自動判斷戰損／勝負。
- 攻城界面的 B 不再單擊中止戰鬥；會先提示工程退出與原版退兵損失尚未校準，經明確確認才中止攻城。
- 野戰與攻城開始／中止都會原子保存部隊狀態、待決衝突與日誌；瀏覽器持久化失敗時恢復原狀。

## 野戰／攻城小隊編成（目前為工程預覽）

進入戰鬥速度選擇後，按 C 進入編成畫面。A 切換現有出陣武將、
方向鍵上下選擇步兵／騎兵／弓箭種類、左右增加／減少該種類的
暫定小隊數量，C 進入核對，再次 C 保存預覽並進入戰鬥控制層；
B 可返回上一階段。當前上限是每個暫定武將單位 15 小隊，
但武官級對應的兵種上限與實際兵力分配仍缺原版證據。
因此編成僅作為可保存的命令意向，不扣兵、不生成戰場小隊、不結算戰鬥。

兩種戰鬥均可在編成中途按 P 保存退出，從標題 Continue 返回
同一個編成階段。可用 QA 入口：
`?qa=field-battle-formation`、
`?qa=field-battle-formation-review`、
`?qa=siege-formation`、
`?qa=siege-formation-review`。

`?qa=close-battle-formation`：獨立接戰陣形操作預覽，普通速度可左右選擇五個暫定編號並以 C 確認；快速不開放選擇。未校準陣形形狀或戰鬥效果，不接入正式存檔。

## 攻城部隊命令預覽

攻城準備完成後，C 開啟具名部隊命令列表，每名參戰攻方武將對應的預覽部隊每日只可記錄一次攻城意向。不同武將可在同日下令，A／START 在戰場根畫面仍為只讀查詢。列表中的「結束本日・工程推進」為手動預覽換日，不是原版時間或戰鬥結算；不改變城防、兵力、資源與勝負。日數與已命令名冊隨存檔保留。

攻城命令列表以左右鍵切換攻城／移動（工程預覽），C 選擇目的地，B 取消。移動與攻城共用每日一次的武將命令額度，未確認的草稿及各武將最後目標可隨存檔保留。移動不等於實際部隊位移，戰場幾何與戰果仍待原版校準。
