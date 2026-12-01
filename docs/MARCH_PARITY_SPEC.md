# 行軍 Parity Spec

## 已由說明書直接確認

Mega Drive 原版說明書的行軍章節明確描述：

- 偶數月出現行軍指令。
- 從城內選擇出陣武將。
- 決定軍資金與兵糧。
- 用光標在中國地圖上指定到目的地的路線，按 C 決定。
- 行軍中同樣消耗兵糧。
- 每日兵糧消耗公式：`全體士兵數 ÷ 100 + 武將數`。
- 兵糧耗盡會造成士兵脫落與武將體力下降。
- 已在行軍中的部隊可再次選擇「移動」並重新指定路線。
- 兩隊以上共同行軍時才出現「分散」。
- 部隊進入村莊時才出現「補給」，可購買武器、米與治療武將。
- 與行軍中的敵部隊鄰接時才出現「攻擊」；選定後立即切換到部隊戰畫面。
- 與敵城鄰接時才出現「攻城」。
- 「結束」完成本國本月的行軍命令；各國策略完成後才執行行軍移動。

來源：

- https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf
- https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf

## 本輪已實現

- 行軍部隊改為世界地圖上的持久實體，不再用「相鄰城市列表 → 瞬移戰鬥」作為主流程。
- 出陣界面加入兵力、軍資金、兵糧和路線入口。
- 路線由地圖方框逐格指定；B 撤回一格，C 決定。
- 行軍中部隊可再次選擇並重新指定路線。
- 行軍部隊菜單改為按原作條件動態顯示：移動常駐；兩隊同點時顯示分散；敵行軍部隊鄰接時顯示攻擊；敵城接近時顯示攻城。\n- 補給不再作為常駐假選項；必須等村莊座標/進村判定校準後才出現。
- 每日兵糧公式按說明書建立為可測試函數。
- 最後一位玩家結束偶數月命令時，才統一執行已下達的行軍路線。
- 行軍部隊在地圖上以勢力旗幟顯示並保留兵力/兵糧狀態。
- 攻城不再使用 `攻擊兵力 × 1.12 >= 防守兵力` 的虛構瞬時勝負公式；攻城部隊保留在地圖狀態中。
- 攻城準備已按說明書建立戰鬥速度「普通／快速」與每部隊最多 15 小隊的明確邊界；尚未確認的小隊分兵公式不猜測。
- 攻城前直接進入一騎討的捷徑已退休；一騎討只能在後續部隊戰中按原作接觸流程重新接入。

- 「攻擊」已不再停留在提示訊息：鄰接敵行軍部隊後會建立持久 `field` conflict 並立即進入部隊戰控制層。
- 部隊戰 conflict 保存攻守雙方 army ID、武將名冊、兵力與進入戰鬥前狀態；目前不套用任何未校準傷害公式。
- pending conflict 隨存檔恢復，避免頁面重載後部隊仍為 engaged 但戰鬥本身消失。

## 行軍人員與回合一致性

- 出陣武將優先使用 source-backed 的城市配屬；只有配屬尚未校準的 scaffold 才退回開局勢力名冊。
- 已隨其他己方部隊出陣的武將不再出現在新的出陣候選中，底層 queue 也會拒絕武將重複出陣。
- engaged / besieging 部隊不能在戰鬥未結束時改寫行軍路線。
- 行軍部隊菜單的「結束」現在真正結束本國本月行軍命令；最後一位玩家結束後才統一執行行軍移動。
- 攻城中止會恢復進入攻城前的部隊狀態，而不是一律改成 waiting。

## 仍待實機校準

- 每一格實際代表多少行軍日數。当前由 `march-runtime-projection.js` 明確標記 `routeNodeDays=1` 為工程基線，不宣稱為原版數值。
- 一個偶數月內實際最多執行多少日/多少格。当前 `executionDaysPerEvenMonth=30` 只是工程月曆基線，待 direct observation 校準後替換。
- 缺糧後每一天的士兵脫落數與武將體力下降公式。
- 全部村莊精確座標及各村補給內容。
- 分散部隊的武將/兵/糧分配界面。
- 「敵軍／敵城鄰接才出現攻擊／攻城」屬說明書直接確認；但目前空間投影仍是工程基線：route step 8 world units、敵軍 8 world units、敵城 24 world units、共同進軍暫以同一地圖座標判定。這些數值集中在 `march-runtime-projection.js`，都不是原作數值。`march-evidence.js` 只有在正/負邊界觀測形成精確一格臨界時才接受新的 adjacency 值。
- 野戰/攻城的戰鬥速度與 15 小隊上限已建模；小隊兵力分配、實時移動、攻擊、傷害、勝負與戰後處理仍待校準。
- 運輸隊與截糧仍待校準。
- 攻城失敗後部隊實際退卻路徑。

以上未校準項不得標記為 1:1 完成。

## Retired prototype path

The original clean-room vertical slice exposed `GameStore.planMarch(from,target)` as an
adjacent-city shortcut that immediately removed troops and created a conflict. That
model contradicts the evidence-backed march flow now implemented by `game/march.js`:
officer/resource composition, free route drawing, persistent world-map armies and
later siege entry.

The legacy API is therefore a hard failure and must never be used as a compatibility
shortcut. Tests explicitly require it to leave city state and pending-conflict state
unchanged. Any future march work must extend the persistent route/army model instead.


## Direct observation calibration pipeline

The direct-observation ledger is `src/game/canonical-march-evidence.js` and is currently empty/blocked.

The calibration workflow is:

```text
local Chinese-ROM image/video
  -> tools/march-evidence-capture.html
  -> single-source verified:false batch
  -> march:evidence:merge
  -> human review / source verification
  -> march:evidence:audit
  -> march-calibration runtime diff
```

Evidence inference is deliberately conservative:

- route-cell size requires matching horizontal and vertical one-cell observations;
- cell/day timing requires at least two equal integer ratios;
- month execution length requires at least two unfinished-route monthly windows with the same day count;
- attack/siege adjacency requires both the last visible-command distance and the next unavailable distance;
- starvation observations are stored, but no casualty/HP formula is fitted yet.

See `docs/MARCH_EVIDENCE_CAPTURE.md`.


## Edition-specific attack transition

The Japanese and Hong Kong Chinese manuals disagree on the transition timing for 行軍「攻擊」:

- Japanese manual P24–25: after choosing attack, field battle begins after the march-command phase ends.
- Hong Kong Chinese manual P24–25: choosing attack transitions into the unit-battle screen directly.

The production target is the Chinese-ROM experience, so runtime follows the Hong Kong Chinese manual and enters field battle immediately. The Japanese timing is retained as edition-specific evidence and must not overwrite the Chinese target behavior.

## Village supply and split runtime

- 補給 is derived from `mapProfile.villages`; the command appears only when the selected army is physically on a verified village coordinate.
- The supply submenu exposes only the documented three families: purchase weapons, purchase rice, and officer healing.
- Prices, quantities, weapon effects and healing amounts remain unverified, so supply records semantic intent without mutating resources or stamina.
- 分散 appears only when at least two friendly armies share the same map point. Because the runtime already stores those armies as separate persistent entities, 分散 reroutes the selected army away from the shared point instead of inventing an unsupported troop/resource split formula.

## 2026-10-08 — 出陣資料完整性保護

- 出陣前以整數及實際城內存量校驗兵、金、米；至少留下目前運行時規定的 100 守軍，拒絕以夾取值掩蓋非法數據。
- 路線的起點必須是出發城或行軍部隊的當前坐標；NaN、無窮大、超出世界邊界的節點直接拒絕，不再悄悄夾到邊界。
- 全部校驗通過後才扣除資源及消耗軍隊 ID；被拒絕的命令不改城池、軍隊或路線。
- 已處於 engaged / besieging 的部隊不能重新發動另一場戰鬥。
- 以上屬於數據完整性約束，不是對原版行軍格距、兵力分配或戰鬥公式的聲稱。

## 2026-10-09 — 禁止單段跨地圖瞬移

行軍路線每個節點目前遵守集中定義的 routeStepWorld 工程基線
（當前 8 world units）。相鄰節點不可相同，也不可超過一格的最大
座標位移；非法新軍路線與改道在變更城池資源、部隊狀態之前即拒絕。

測試中的遠距城市攻城會先建立逐格路線，再執行足夠的行軍日數。
這一層是 runtime 安全邊界，並不宣稱格距、移動天數或斜向步行規則
已獲中文 ROM 直接證據校準。


## 2026-10-09 — conflict isolation and small-garrison draft

- With pendingConflict active, queueMarch, rerouteArmy, executeMarchTurn,
  advanceMarchArmies and marchSupplyOrder reject changes before mutating troops,
  military funds, rations, routes or strategic calendar.
- March stepping accepts explicit nonnegative integer days only; malformed
  timing input cannot silently consume resource fields.
- Initial composition troops are clamped to city troops minus the existing
  100-troop engineering garrison. The draft for a 200-troop city is 100.
- These are runtime safety guarantees. The 100-garrison and 8-world-unit
  movement limits remain provisional pending direct original-game proof.


## 2026-10-09 — Prevent phantom commanders

The domain-layer march entrypoint now rejects non-string officer names and,
when a faction opening roster exists, rejects names outside that roster.
The 189 scaffold fallback only verifies membership in the provisional
faction roster; it does **not** claim original city-specific placement.
When source-backed city assignments are available, only named officers
actually stationed in the departure city can lead an army. Failed validation
happens before troops, gold, grain or army IDs are consumed.

## 2026-10-09 — Atomic command persistence

- A source-backed city can dispatch only genuinely stationed named
  commanders. A provisional scaffold city can use only members of its
  own faction opening roster; this is not an assertion of city placement.
- Officer-availability queries are read-only and must not initialize empty
  persistent army arrays or consume army IDs.
- Queueing a new army rolls back deducted troops, food, gold, appended
  army, incremented army ID and command log when storage fails.
- Rerouting an army likewise rolls back its route/index/status and log on
  failed save. Invalid orders and failed persistence cannot change the
  strategic state. Regression tests include first army and later armies.

## Atomic strategic turn completion

The final human's even-month completion now executes march movement inside
`GameStore.finishCurrentTurn()`, then advances the calendar and persists both
in one write. A failed write restores army positions, ration/starvation
counters, statuses, turn metadata and log; retrying cannot consume a second
monthly movement window. Earlier human turns do not move armies. This closes
an existing runtime integrity defect without changing provisional timing or
introducing original-game combat or starvation formulas.


## March and combat entry transaction boundary

The standalone `advanceMarchArmies` stepping API restores army object identity,
route position, provisions, starvation counters, log and uninitialized army/ID
fields on a failed save. The production monthly transition remains the single
save in `GameStore.finishCurrentTurn`. Field/siege initiation is restricted to
the march phase and rejected entry does not initialize an absent army ledger.
These are runtime integrity fixes; no new combat result or timing formula is
inferred.


## Explicit siege target and read-only map queries

- Army hit testing, friendly stacks and enemy proximity queries are read-only;
  they do not create an army list or reset the next army ID.
- Siege entry validates the explicitly requested enemy city's position instead
  of requiring it to be the first nearby city in map iteration order. The
  current single-target menu still uses the existing first-match discovery.
- No original distance, target ordering or combat outcome is inferred from
  this engineering correction; the existing projection remains provisional.


## Overlapping army cursor hit regions

Army selection uses the closest friendly marker within the existing square
hit region. An adjacent army at the cursor's exact position is no longer
shadowed by a previously created army. Equal-distance and same-position
matches retain stable array order. The production map command and status
preview use the same query. This corrects the existing browser interaction;
it does not establish the original game's cursor radius or stack-selection
rules, or change march movement/attack distances.

## Production route projection and officer-selection consistency

- The production route-prompt scene reads the same `MARCH_RUNTIME_PROJECTION.routeStepWorld` value as the domain route validator. Route editing and command validation therefore cannot drift through separate hard-coded grid sizes.
- The officer picker refreshes the live eligible roster before handling each input, removes selections that became unavailable, and clamps its cursor to a valid row.
- March composition confirmation and final route submission revalidate the selected officers. If all selected officers have become unavailable, route submission is rejected before the army command is queued.
- These are consistency safeguards only. They do not change the original game's uncalibrated route size, timing, officer placement or dispatch rules.

## Resumed march execution integrity

Before applying an elapsed movement window, all marching armies are checked against
the existing resource and route-step engineering bounds. A malformed later army
must not partially debit an earlier army, teleport across a saved route or
consume a negative ration balance. Zero elapsed movement preserves prior
starvation accounting. These are integrity constraints on the existing playable
projection, not a claim about the original movement rate or starvation effects.

## Stacked army selection and split confirmation

The previous exact-hit rule still hid every friendly army after the first at
an identical map point. In the march command menu, LEFT/RIGHT now cycles the
existing friendly stack identities, resets the command selection and shows the
selected officer (or army ID) and index. It changes no campaign state. Selecting
分散 submits the chosen army's route through the existing persistent reroute
transaction; the same-position condition is rechecked at commit. Other armies
and resource ledgers remain unchanged. This makes the documented conditional
split command usable with either overlapping army. The cycling key mapping
and stack geometry remain engineering conventions, not measured original input.

### Read-only march menu and map rendering

Army selection and rendering use the non-initializing `readArmies` lookup. A
stale menu or absent ledger does not initialize `armies` or `nextArmyId`.
Explicit march initialization remains separate. This closes the stacked-army
selection regression without changing resources or original-game rules.

### Army identity and legacy dispatch integrity

The generated army ID sequence is allocated without mutating the campaign,
using both the saved next ID and the highest existing generated ID. A
legacy missing or stale sequence is repaired only when dispatch commits.
An exhausted sequence rejects dispatch before any city resource debit.
Duplicate or malformed identities fail save validation and live dispatch
rather than silently renaming participants referenced by pending battles.
A failed save restores the original sequence, resources and army references.
These are persistence invariants, not original-game mechanics.

## City dispatch beneath overlapping army markers

The existing map hit regions can cover both an owned city and a friendly
army, including immediately after a dispatch while that army is still at
the departure city. Army-first selection previously hid the city dispatch
workflow at the same cursor position. The army menu now exposes an explicit
city dispatch navigation row when the cursor also targets an owned city.
It uses the existing production composition, officer eligibility, route
and atomic resource-debit workflow. The previous army remains untouched.
This row is an engineering accessibility fix, not a measured original
menu command. The original army-command order remains unchanged.

## Encounter and completed-route integrity

Field battle lookup and admission share the same bounded integer-coordinate predicate; malformed saved coordinates cannot bypass the adjacency check. Siege admission also rejects invalid army coordinates. A restored marching army already at its final route node must still match that position; if valid, it changes to waiting without overwriting the last ration or starvation accounting. Battle cancellation reads existing armies without initializing the legacy ID counter. These changes enforce existing engineering projections, not newly calibrated original timing or combat effects.

## Stationed officer read model

The verified city officer drilldown and country overview now exclude named
officers deployed in an army of that faction, regardless of the army's
march/wait/battle status. They read the existing army ledger without
rewriting the opening assignment or persisted opening officer count. The
scaffold still exposes only its explicitly unverified faction roster;
it cannot establish a city headcount. This is an internal consistency
projection, not evidence for the original return-to-city, transfer or
post-battle officer-placement rules.

### Officer-only march (cross-edition community observation)

A contemporary 1992 Japanese player report describes removing a commander's soldiers and marching with provisions; a later Japanese play record describes the same zero-soldier transport interception technique, and Chinese player guides describe officer-only departure even without provisions. These are corroborating workflow reports, not direct target-edition numeric captures.

- https://groups.google.com/g/fj.sys.famicom/c/5q-x1Huko2c
- https://oreore.red/md-sangokushiretuden
- https://www.sohu.com/a/338382887_120303910

The existing production march composition and queue now accept zero soldiers with a known named officer. Positive allocations retain the provisional 100-soldier garrison guard; the later precise-troop slice permits sub-100 allocations only for known named-roster sorties. A city below 200 can still draft zero soldiers without reducing its existing garrison. The existing food formula still charges the officer count and records starvation if provisions run out. No experience, health changes, cargo interception result, original speed or officer-only combat result is inferred. Exact target-edition eligibility and troop reassignment require direct capture.

### Narrow officer-only home return
- [x] A Chinese-edition recorded-play description (2019-04-10, https://www.youtube.com/watch?v=K2J3b1WObyI) reports an officer-only circular route returning home. The runtime now releases a known named officer from a completed route ending exactly at the still-owned departure city when troops and remaining gold/food are all zero. No city resource, opening roster, experience or health change is inferred; both persistence paths retain rollback. This is a limited engineering projection, not verified original return geometry or full lifecycle.
- [ ] Capture normal home and other-owned-city arrivals, routes passing through cities, resource delivery, officer reassignment and health/experience. The cited recording describes a special exploit context, not a general return formula.

### Precise march funds and live army summary

- Japanese MD play log (2023-05-27, https://saitamat.blog.fc2.com/blog-entry-378.html) distinguishes precise departure funds from fixed 10,000-unit transport cargo. The HK manual pp.24–25 also documents choosing funds and provisions before routing. Production composition now permits every integer gold amount within the current city treasury, with default one-unit changes and optional 10/100/1000 step shortcuts. The step shortcuts are engineering UI, not verified original controls. The existing queue transaction still owns the actual debit.
- The active army menu projects the selected army's actual funds, provisions and officer count (HK manual pp.24–25 indexed figure description), retaining troop count as an engineering readout and showing unknown balances as unknown. No cargo transfer, combat, or resource formula is inferred. Exact original labels, layout, numeric input and limits remain open.


### Small named-officer sorties and precise troop allocation

A Chinese player guide (2019-09-03, https://www.sohu.com/a/338382887_120303910) describes a ten-soldier sortie in its training exploit walkthrough; https://zhidao.baidu.com/question/589166069091354725.html repeats the same report, not independent confirmation. This is workflow evidence against a universal hundred-soldier dispatch minimum, not a calibrated allocation limit. The HK manual pp.24–25 confirms the daily ration formula, while pp.30–31 indexed figure text illustrates a non-round tactical soldier count (171); tactical counts do not establish departure controls. No page image was accessible (HTTP 403).

Production named-roster composition now supports integer allocations including ten soldiers, with 100/10/1 engineering input steps. The existing 100-soldier retained garrison, anonymous legacy minimum, officer membership, resource debit and route transaction remain protected. The default coarse adjustment is retained; the exact original troop allocation UI, per-officer capacity, active/reserve assignment and rounding rules are uncalibrated. No new combat or recruitment effects are inferred.

### Provision-day input and reviewed dispatch integrity

- Production march composition now supports 1/10/100-day adjustment steps for the existing 0–999 day provision input. HK manual pp.24–25 confirms the daily ration formula; Chinese player report https://zhidao.baidu.com/question/589166069091354725.html describes a 999-day supply. This corroborates reachability, not the original shortcut mapping or exact maximum. The existing engineering cap is unchanged.
- The current troop/officer ration and live city stock still determine the actual debit. A route confirmation rejects a changed officer selection or insufficient grain instead of silently submitting a different composition. No new original ration rounding or starvation effects are claimed.


### Named-officer garrison constraint

- [x] Chinese-edition community play report (2011-03-02, https://www.ptt.cc/bbs/Old-Games/M.1299062635.A.D94.html) describes leaving at least one officer to guard a city. Enforce this at named dispatch against verified city placement, including officers already deployed. In the provisional map, prevent exhausting the known faction roster without inferring a city's actual garrison. Show the limit in the production picker; a rejected dispatch does not consume troops, supplies, funds or army IDs.
- [ ] Verify exact governor/ruler eligibility and the city-local rule in original Chinese-edition frames. The scaffold faction-wide guard and picker behavior are engineering approximations, not measured original controls. Existing troop and anonymous legacy constraints remain separate.


### Narrow empty-city occupation (cross-edition play reports)
- [x] On source-backed canonical scenarios only, a newly completed exact-endpoint march with one named non-ruler officer and no soldiers may occupy an uncontested neutral city with explicitly zero gold, rice, troops and officers. Move the real roster row and remaining carried gold/rice into the city, remove the army, and preserve the remaining home garrison. City records are replaced atomically with march state; both save-failure paths roll back. No original opening evidence files are modified.
- [ ] Verify Chinese-edition arrival/contact geometry, occupation timing, contested arrivals, ruler/governor roles, nonempty neutral balances, troops, and other city fields. The current scaffold is deliberately excluded; this slice becomes playable when canonical map and scenario gates are satisfied. Endpoint rules and transfer of remaining rather than initial cargo are engineering projections, not measured target behavior.

### Narrow home cargo return (engineering conservation projection)

- [x] On a source-backed canonical scenario only, a newly completed, unique and uncontested exact-home endpoint can release one named non-ruler officer with zero troops and return remaining carried gold/rice to the still-owned departure city. The roster remains unchanged. Reject invalid/overflowing balances, duplicate officers, shared endpoints and active recurring assignments; preserve cargo in waiting armies when blocked. Both persistence paths restore original city and army references on failed writes. Scaffold and existing no-cargo return behavior remain unchanged.
- [ ] Direct Chinese-edition cargo-return amounts, timing, officer health/experience, positive troop return and other-city arrival are not calibrated. This is a conservative ledger closure, not original-game proof or a reason to enable the canonical gates.

### Canonical exact endpoint input

In canonical route editing only, A explicitly appends the unique nearest city/village marker within one existing route step. Equal-distance targets or an already-exact marker are inert. B removes that node, C still commits the reviewed route through the existing transaction, and the final node consumes the existing projected movement time. This bridges off-lattice landmark positions to the narrow arrival/supply workflows without claiming original input or timing parity; no new city, village, movement or settlement evidence is inferred.


### Canonical zero-balance home return integrity

- [x] Canonical officer-only home arrivals now use one guarded settlement path after all march movement, including arrivals whose provisions are exactly exhausted. Zero remaining cargo no longer bypasses the source-backed scenario, unique endpoint, single non-ruler officer, roster uniqueness, competing army, recurring assignment or safe-balance guards. Preserve city records when no cargo is transferred; retain blocked armies at the endpoint. The legacy scaffold no-cargo return remains unchanged. Both persistence paths keep rollback coverage.
- [ ] Positive troop return, other-owned-city relocation, starvation consequences and exact Chinese-edition arrival/contact rules remain uncalibrated. This is a consistency fix for the existing conservative projection, not a new original-game rule or a canonical activation change.


### Narrow fed troop home return (engineering conservation projection)

- [x] On the existing canonical-only single non-ruler home-return path, credit the current positive troop balance and remaining gold/rice once if no starvation has been recorded. Validate the garrison balance and safe integer sum; retain all existing roster, ownership, assignment and contact guards. Keep ambiguous or starved armies waiting. Both persistence paths retain rollback; scaffold and empty-city occupation are unchanged.
- [ ] Original active/reserve allocation, starvation casualties, multi-officer and other-city arrivals remain uncalibrated. This is ledger conservation, not original-game proof; production canonical activation remains blocked.


### Canonical owned-city arrivals (engineering conservation projection)

- [x] Generalize the guarded home settlement to multiple named non-ruler officers, and permit a newly completed route ending exactly at another still-owned canonical city to relocate those existing officer rows and credit remaining gold/rice and the current fed troop balance once. Preserve the source garrison, unique roster identities, existing assignments and contested-endpoint guards; use copy-on-write for both persistence paths. Scaffold return and neutral occupation are unchanged.
- [ ] Verify original Chinese-edition owned-city arrival, troop allocation, officer roles, timing and the separate inspection 調動 command. The 2024 Chinese recorded-play series (https://www.bilibili.com/video/BV1i4421F7cq/, 195 and 197 segments) is a relocation observation lead, not proof of this exact march rule. No production evidence or activation changed.


### Fed officer-only relocation and destination troop accounting

- [x] Extend the existing canonical owned-city arrival transaction: a fed zero-troop army arriving at another owned positive-troop city records the arriving officers as known-zero and preserves valid known-zero destination balances, provided there is no other destination-linked army. No city soldiers are created or redistributed. Starved arrivals, positive troop arrivals, invalid ledgers and active destination dispatches do not establish a new allocation ledger. Validate persisted zero records even in arithmetically trivial city states. Cover rollback, reload and guarded cases.
- [ ] Original individual allocation/capacity, recruitment cost, and active/reserve semantics remain uncalibrated. HK manual p.23 confirms adjustment after recruitment; Chinese and Japanese community training reports describe removing and returning soldiers (https://zhidao.baidu.com/question/589166069091354725.html and https://wazap.com/cheat/経済的に訓練する/4309/), but do not establish exact costs or limits. This is an engineering ledger projection only; canonical activation is unchanged.


### Narrow personal troop march round trip (engineering conservation projection)

- [x] A single named officer departing with exactly their known positive personal balance from a complete explicit canonical city split keeps the other city allocations and its unassigned pool intact. Persist the exact dispatch marker and a zero city balance for the deployed officer; the read model still hides the active split. A fed, uncontested home return restores the personal balance only if the complete residual ledger survives and no other army is linked to the city. Other compositions and other-city arrivals retain the existing invalidation behavior. Save validation rejects malformed dispatch markers; tests cover in-flight reload, mismatched or invalidated ledgers and both persistence paths.
- [ ] Original troop composition, casualty effects, multi-officer allocation and positive personal balances across other-city march arrivals remain uncalibrated. No evidence or default map activation changed.

### Exact personal troop relocation (engineering conservation projection)

- [x] Preserve the original persisted allocation row order at exact dispatch, fixing the two round-trip CI regressions caused by rebuilding rows in roster order.
- [x] A fed single-officer exact-assignment march may retain both city splits when arriving at another owned city with a complete known stationary split and no other source/destination-linked army. Remove the departing zero row from the source ledger and append the exact personal balance to the destination; both unassigned pools remain unchanged. Unknown or invalidated splits retain the existing conservative invalidation. Regression tests cover reload and both persistence paths.
- [ ] Multi-officer personal splits, original arrival semantics, casualty effects and recruitment/capacity rules still require calibration. No original observations or canonical activation changes.

### Exact multi-officer troop dispatch (engineering conservation projection)

- [x] Generalize the exact canonical dispatch snapshot to multiple named officers when their complete explicit personal balances sum to the positive dispatch total. Preserve the existing single-officer scalar save format; multi-officer snapshots contain one nonnegative balance per selected name and reject duplicate, missing, foreign or unsafe rows on load. On fed home return or owned-city relocation, restore each known balance only when the surviving total still matches and the existing complete-ledger and conflict guards pass. Preserve ledger order and both unassigned pools; inexact or invalidated splits remain unknown. Regression cases cover reload, both persistence paths and rollback.
- [ ] Original multi-officer composition limits, casualty allocation, arrival timing and recruitment rules still require direct target-edition calibration. No new original evidence or default canonical activation changes.


### Exact assigned-soldier composition shortcut

- [x] Production march officer selection displays known personal balances; START on the troop row uses the exact sum of the selected officers' positive combined explicit allocation, recalculates provisions and retains the provisional garrison guard. Route submission rechecks every reviewed personal balance, even if the total has not changed. Manual troop edits or deliberate officer changes clear the exact review. Unknown splits are not guessed. This is a provisional input shortcut, not measured original controls; the existing dispatch transaction owns the resource debit.
- [ ] Original recruitment cost, population, individual capacity and training effects still require target-edition observations. No original evidence or canonical activation changes.


### Fed officer-only arrival preserves explicit destination balances

- [x] A fed zero-soldier relocation to another source-backed owned city with a complete stationary explicit allocation no longer downgrades that allocation to a partial known-zero ledger. Keep every existing personal balance and its persisted row order, append zero balances for the arriving officers, and retain the destination's unassigned pool. Both persistence paths roll back on failure; save/reload and starvation/linked-army guards are covered. The source ledger remains conservative, and no recruitment, training, combat formula or canonical activation is changed.
- [ ] Original zero-soldier arrival and reassignment behavior remains to be measured in the Chinese edition; this is conservation of the existing runtime model, not a new verified original rule.
