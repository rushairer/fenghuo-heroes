# Inspection Command Parity v1

## Scope

This slice restores the **menu hierarchy** of the odd-month inspection/command phase.
It does not claim that the current numerical command effects are original-game formulas.

## Evidence

Primary structure source:

- Japanese Mega Drive manual:
  https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf

Chinese-ROM cross-checks:

- Chinese overview:
  https://zh.wikipedia.org/wiki/%E4%B8%89%E5%9C%8B%E5%BF%97%E5%88%97%E5%82%B3_%E4%BA%82%E4%B8%96%E7%BE%A4%E8%8B%B1
- Long-running Chinese-ROM player documentation:
  https://www.mobile01.com/topicdetail.php?f=37&t=3156936

## Target hierarchy

### 內政

1. 開發
2. 調動
3. 情報
4. 福利
5. 任命
   - 太守
   - 軍師
   - 官職
6. 稅率
7. 教育
8. 運輸
9. 結束

### 外交

1. 同盟
2. 計策
   - 離間
   - 暗殺
   - 火計
3. 情報
4. 借款
5. 還款
6. 結束

The important structural correction is that 離間 / 暗殺 / 火計 are **not** three
top-level diplomacy commands. They are children of 計策.


Chinese-ROM player documentation also records 任命 as a second-level structure with
太守 / 軍師 / 官職 panels. Runtime now restores those three entries, but appointment
eligibility and effects remain blocked until officer city assignment, ability
thresholds and the office table are verified.

### 軍備

1. 徵兵
2. 武器
3. 情報
4. 人材
   - 探尋
   - 選拔
     - 說服
     - 貢品
5. 防衛
6. 訓練
7. 結束

The project targets the Chinese-ROM wording `軍備`. Some secondary summaries use
`軍事`; do not silently switch the visible Chinese target label without direct
Chinese-ROM screen evidence.


Chinese-ROM player documentation records 人材 as a nested workflow rather than one
flat action: 探尋 and 選拔 are the first branch, and 選拔 further branches into
說服 and 貢品. Runtime restores that hierarchy and recursive B/C navigation. The
search pool, selectable targets, gift amount and success formulas remain unverified,
so none of these branches may change officer ownership or money yet.

## 情報 behavior

The original manual explicitly says 情報 can inspect both own and other countries'
status and can be used any number of times in the month.

Runtime behavior therefore is:

1. choose 情報 from any of the three command groups;
2. open the 40-country status browser;
3. C opens the highlighted country's status;
4. C may continue into the officer list/status hierarchy already established by the
   status-screen parity work;
5. B walks back through those screens and finally returns to the original command menu;
6. no city resource is mutated and no prototype formula is executed.

Ordinary command-phase access to the country overview remains read-only with respect to
command targeting; only the explicit 情報 command enables this documented drilldown.

## 運輸 behavior boundary

The first runtime slice restores only the evidence-backed destination step:

1. the current command city is the source;
2. entering 運輸 returns to the strategic map for destination targeting;
3. C accepts only another city owned by the active faction;
4. B returns to the command menu;
5. choosing a destination does **not** immediately subtract or add 金/米.

Loading amounts, route creation, transport-unit speed and interception resolution stay
blocked until their exact interaction and timing can be calibrated. This prevents the
remaster from replacing the original interceptable transport process with an invented
instant-transfer UI.

## End-command behavior

The manual explicitly documents an end command that terminates the current month's
orders and advances to the next ruler/phase. Runtime `結束` therefore calls the
existing turn-finalization/save flow only after an explicit confirmation; it is not passed to `executeInspection()` as a fake city action. HK manual pp.22–23 describes choosing 是 before proceeding to the next ruler's strategy. All three explicit 結束 entries now open a yes/no confirmation: C on 是 proceeds, C on 否 or B returns to the same command selection. A and START do not confirm this dialog. The default 否 and panel geometry are provisional safety/presentation choices. The existing last-human save prompt follows the affirmative choice; B there returns to the originating command menu. The engineering START shortcut remains unchanged.
Source: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf

## Formula boundary

Menu presence and hierarchy are evidence-backed. Most command **formulas are not**.

The old vertical slice once contained fixed placeholder effects such as fixed gold
costs, fixed development/training increments, a fixed +300 loan and a food-ratio
recruitment formula. Those prototype mutations are now retired. A command whose
`effectEvidence` remains `unverified-formula` must not change city resources,
troops, governance, defense, training, diplomacy or officer state.

The only numerical/configuration behavior that may mutate state is behavior already
moved into an evidence-specific module (for example the persistent 0-99 tax-rate
configuration). Settlement formulas remain separate and unimplemented until verified.

### Qualitative evidence already useful for the next slices

Chinese-ROM player documentation gives several workflow-level facts that are useful
without pretending they are exact formulas:

- 開發 uses an executing officer and a user-chosen money investment; player reports
  associate better results with higher intelligence.
- 福利 uses an executing officer and a money investment; player reports associate
  the command with governance/unification improvement and officer virtue.
- 教育 targets non-ruler officers and accepts a money investment; reports describe
  loyalty/virtue effects, including a known 1-gold edge case.
- 借款 / 還款 require an alliance relationship.
- 訓練 cost is related to the soldiers carried by the trained officer and affects
  morale; the exact cost/result formula is not yet verified.
- 運輸 is an own-city-to-own-city resource workflow. Chinese-ROM player documentation
  says 金 and 米 may be sent separately or together and reports a value of 20,000, while
  old player notes confirm transport units can be intercepted on the march map. The
  current evidence does not resolve whether 20,000 is a combined or per-resource cap,
  so runtime does not enforce that number yet.

These are **workflow clues**, not permission to invent numbers.

Rules for later work:

- keep menu structure evidence separate from formula evidence;
- implement input/target/amount state machines before numerical effects when only the
  workflow is known;
- replace blocked effects only from manual/ROM/emulator evidence;
- never infer exact formulas from another Three Kingdoms title;
- never promote a community heuristic or prototype number to a parity fact.

## 2026-10-09 — 開發、福利、教育的命令準備流程

- 開發／福利：選執行武將、設定投入金、預覽、確認。
- 教育：選非君主對象、設定投入金、預覽、確認。
- 城市配屬優先使用經驗證的 per-city officer assignments；189 scaffold 僅有勢力名冊時，界面明確標記「城市配屬未校準」。
- 投入金採整數範圍且不得高於城內現有金，確認時再次驗證。B 可以逐步返回或取消。
- 沒有經直接證據校準的數值公式，確認僅作預覽；不扣金、不消耗武將回合、不修改城市或武將狀態。
- 固定 QA：inspection-develop、inspection-welfare、inspection-educate。

後續須以中文原版實機資料驗證金額輸入上下限、步進方式、執行次數和效果公式，才能從準備流程升級到真實命令效果。

## 2026-10-09 — 調動命令準備流程

- 選擇當前命令城的候選武將（排除已出陣者），再選擇另一座己方城市，最後進入核對畫面。
- 若劇本具備已確認的 city-officer placement，候選名單受原駐城資料限制；scaffold 仍展示帶明確提示的暫定勢力名冊。
- 每次確認均重新檢查出發城、目的城及武將可用性；城池改易或武將已出陣時拒絕提交。
- B 可逐層返回或取消。
- 調動效果尚未實施。原版移動時序和後果尚缺直接來源，預覽不改變武將位置或資源。
- 固定 QA：`?qa=inspection-transfer`。

## 2026-10-09 — 稅率狀態門禁

- 稅率只能在單數月的已選擇「內政」命令階段被寫入，其他命令分類及行軍月均拒絕。
- 允許的持久配置仍是 0 至 99 整數；設定時不做未校準的稅收／統治力即時結算。
- 此權限校驗位於 GameStore 層，而不只在界面菜單中，避免從其他入口繞過月別與分類限制。


### Domestic draft integrity

- 開發／福利／教育 candidates exclude officers currently deployed in armies,
  consistently with the existing transfer draft guard. Confirmations recheck
  the active inspection phase, current city ownership and live officer roster.
- If the treasury becomes empty while editing, retain the last draft and show
  an error; confirmation requires a positive safe-integer amount within budget.
- These guards prevent invalid previews; they do not establish original-game
  officer action eligibility or implement any numerical effects.


### Transfer draft phase and destination integrity

- Forward confirmation is restricted to the live inspection phase; backing out remains available.
- Officer selection requires at least one still-owned destination in the draft, not ownership of the default selected destination. On entering destination selection, recover a stale default by selecting the first remaining eligible city.
- Destination and review confirmations continue to validate the selected city and the live officer roster. No transfer effect, cost or timing is inferred.

### Country status browsing (HK manual pp.16–17)

The survey and explicit 情報 country-status screens expose the documented
field sequence and vertical scrolling, with A unused, C opening the
officer list and B returning to the previous view. The scroll position is
scene-local and never modifies campaign resources or command selection.
Missing data (governor, debt, population, agricultural ratio) remains unknown;
existing scaffold values are not original-game evidence. The six-row
window and right-side placement are provisional pending direct frame
measurement. The command-entry city status retains its existing behavior.
Source: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf

### In-game presentation settings (HK manual pp.6–7,20–21)
A on the basic category menu opens presentation settings. C commits animation and text speed together; B cancels. No category lock or strategic effect is issued. Missing legacy values default in the draft. The UI uses provisional left/right focus and up/down edits; strategic messages reveal at provisional 16/32/64 characters per second without changing dismissal. Animation is stored but original command cutscenes are still missing. The exact layout, input and timing require direct capture.
Source: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf

### Recruitment preparation (HK manual pp.22–23)
Recruitment is documented in multiples of 100, paid in gold, followed by distributing soldiers among officers. The indexed screenshot description contains a 1000-person/1000-gold example and separate active/reserve counts; direct scan retrieval returned HTTP 403. This single example cannot establish a global price or the allocation model. The production command opens a read-only amount draft then a named recipient selector, excluding deployed officers and rechecking ownership, phase and roster. C previews only; B backs out. Unknown costs, active/reserve values, and officer capacities stay unknown. Input shortcuts and 999900 draft cap are provisional UI constraints, not verified original limits. No gold, troops, population, or officer assignment is modified.
Source: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf

### Recurring development/welfare configuration (HK manual pp.20–21)
The manual describes recurring monthly development and welfare with an assigned officer and budget. The final review now persists a per-city, per-command configuration; reopening restores the prior budget and eligible officer. Education remains a read-only preview. Plans are tagged configured-unapplied, owner and roster evidence are retained, and stale ownership hides a plan. No resources or attributes are changed, and no officer is locked from other commands. Monthly debit timing, effects, overlapping assignment restrictions and cancellation/suspension still need direct evidence. This supersedes the earlier preview-only statement for development/welfare configuration, not the effect boundary.

### Recurring defense configuration (HK manual pp.22–23)
Defense may continue each month, like development and welfare. The military menu now opens the shared officer/budget draft and stores a separate configured-unapplied defense plan, preserving the legacy domesticPlans save key. Only the military inspection category may commit defense; development and welfare still require domestic. The actor/budget input is a provisional reuse of the existing configuration flow, not a measured defense screen. Actual settlement, affordability over time, officer exclusivity and defense effects remain blocked. QA: inspection-defense.

### Recurring configuration removal (engineering lifecycle)

Reopening an existing unapplied plan shows the saved officer and budget. C
edits; A opens a separate removal confirmation; B leaves the plan unchanged.
Removal is possible even when the treasury is empty or the assigned officer
is no longer eligible. The store rechecks category, ownership, conflict state
and the reviewed plan snapshot; a failed save restores the old ledger.
Only the chosen configuration is removed, not other assignments or resources.
This closes the configuration lifecycle, not a measured original release
command or its key mapping. Officer occupation and monthly execution remain
blocked pending target-edition evidence. The Japanese play log
https://saitamat.blog.fc2.com/blog-entry-378.html describes exclusive ongoing
development/welfare duties but does not establish Chinese-edition removal
controls or exact release/settlement order.

### Exclusive recurring configuration slots

The Japanese MD play log (2023-05-27,
https://saitamat.blog.fc2.com/blog-entry-378.html) describes separate ongoing
development/welfare assignments that preclude other duties. The HK manual
documents recurrence, but the Chinese-edition release and eligibility scope
are not yet measured. Production configuration now excludes names already
assigned to another recurring slot in the same faction, including defense as
an engineering consistency guard. The current slot is exempt. Revalidate
at review/commit, ignore plans whose owner no longer matches the city, and
allow legacy overlapping configurations to load and be cleared or reassigned.
Education targets, marching, and other command families are unchanged.
No monthly cost, officer attributes or original action timing is inferred.

### Narrow canonical transport runtime

The HK manual pp.20–21 and Japanese play log (2023-05-27) confirm own-city cargo and fixed choices. For source-backed canonical campaigns with a verified direct city connection, the engineering runtime now debits cargo at dispatch and stores a distinct transport entity. Bounded straight-line interpolation and two nodes per day are provisional and are not original path/clock measurements. Intact delivery happens at the final endpoint on an uncontested even-month window. Any opposing army at the beginning or end of the window, changed endpoint ownership or overflowing destination balance holds the cargo; no capture is settled. Scaffold and unsupported connections still use the existing no-debit preview. Exact original interception/arrival timing, geometry, marker and loot destination remain blocked.

### Transport spatial guard and narrow stationary raid (engineering projection)

The previous global enemy freeze has been superseded by a conservative swept-path guard. Cross-edition guides corroborate overlap raiding (see evidence catalog). A unique stationary opposing waiting army already on the convoy's intermediate point may now receive its intact cargo, only with complete movement snapshots and no competing contact at that point. The convoy is removed and the provisional result logged atomically. All other potential contacts retain cargo; recipient, amount, original timing and alliance behavior remain uncalibrated. The default scaffold is still preview-only.


### Narrow inspection officer transfer (engineering conservation projection)

- [x] HK manual pp.16–19 describes city soldiers as the sum of officer-assigned and unassigned soldiers; the command menu documents 調動, but its exact effects and timing are not established. In a source-backed canonical campaign, only an owned source with explicitly zero city soldiers may immediately relocate one stationed non-ruler officer to another owned city after review. Recheck domestic phase/category, conflict, unique roster, deployment, recurring assignments and remaining garrison; retain the original officer row, leave all resource balances and calendar unchanged and save atomically. The provisional result is labeled in the production scene. Unsupported scenario provenance remains preview-only; positive source soldiers block settlement rather than inventing individual allocations.
- [ ] Capture original Chinese-edition 調動 timing, governor/ruler eligibility, soldier accompaniment, costs and other city effects. No original observations or activation gates changed; zero-soldier eligibility and immediate application are conservative engineering restrictions, not measured original rules. Manual: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf (indexed text accessible; screenshot fetch returned HTTP 403).

### Recruitment current-balance read model

The recipient step now shows a stationed officer's existing soldier balance when logically determined by a verified zero-total city. The assigned/unassigned projection is separate from the uncalibrated active/reserve fields. Recruitment remains preview-only; no guessed allocation, cost or capacity is applied.

### Narrow assigned-soldier inspection transfer (engineering conservation projection)

- [x] A reviewed canonical domestic transfer may relocate a known positive personal soldier balance only when both city splits are complete and no linked army is deployed. Transfer the exact reviewed balance with the real officer row, preserve both unassigned pools, other explicit balances and city gold/rice, reject stale amounts and unsafe sums, and save atomically. Zero-balance transfers also preserve existing complete explicit allocations. The review displays the soldier count; legacy unknown splits remain blocked. Regressions cover reload, stale and blocked settlement, and storage rollback.
- [ ] The Chinese-edition transfer timing, accompanying soldier behavior, costs, eligibility and capacity remain uncalibrated. This is a provisional conservation transaction, not original-game proof. No original evidence or default canonical activation changed.

### Officer morale and training preparation

- [x] Model optional explicit nonnegative integer morale on the officer row, independently of city training and troop allocation. Unknown values remain unknown; validate optional persisted values, preserve legacy saves, and expose stationed runtime values in the officer-status panel. This is a storage shape, not an original numeric range.
- [x] Military training opens a read-only officer picker with current personal troops, morale, treasury and explicit unknown cost/gain. Refresh live roster and ownership at input time; cancellation and blocked confirmation do not write resources or morale. The UI is a provisional observation aid.
- [ ] Capture Chinese-edition training selection, costs (including zero soldiers), morale increments and cap, effects on attack, and original timing before enabling actual settlement. Chinese guide https://www.sohu.com/a/338382887_120303910 and Japanese reports https://uw.netlify.app/details/md/173 and https://wazap.com/cheat/経済的に訓練する/4309/ corroborate personal morale surviving troop reassignment, but differ on zero-soldier cost. No new formula, initial values, or canonical activation is claimed.
