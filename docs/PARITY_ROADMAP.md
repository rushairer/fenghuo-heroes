
## Strategy-map visual parity reset — direct reference priority

The user-supplied target screenshot shows that the current strategy inspection surface
has a structural visual mismatch, not merely missing HD detail. See
`docs/STRATEGY_MAP_VISUAL_PARITY.md`.

Before more map micro-detail work:

- [x] Rebuild inspection composition as map-first with compact upper-left status plaque.
- [x] Remove the large bottom instruction panel from the target-parity inspection state.
- [x] Disable visible provisional node-link road rendering unless direct evidence proves it.
- [~] Calibrate camera scale and landmark bounding-box ratios from direct target frames.
- [ ] Replace mixed blue/purple mountain assets with a coherent target-derived terrain language.
- [ ] Eliminate visible terrain tiling seams.
- [~] Calibrate deep-blue river width and irregular bank silhouette from reference frames.
- [~] Rebuild fort/flag/cursor silhouettes from direct target screenshots before further micro-detail.

### Fort and cursor silhouette pass — 2026-09-23

The target fort no longer delegates to the generic rectangular fort renderer. It now has
a compact wall, central keep, two side towers, three roof silhouettes and a dedicated
hot-pink/gold banner, with faction color reduced to a small gate identity mark. The
target cursor drops its faint inner rectangle and is now a high-contrast four-corner
white bracket with a dark under-stroke.

### River silhouette pass — 2026-09-23

River presentation now samples each canonical Bézier segment at five positions instead of
three for shoreline modulation. Alternating water-edge scallops create shallow inlets on
both banks while the canonical center path remains untouched. This specifically targets
the prior smooth-pipe appearance; canonical river geometry is still not claimed.

### Calibration contract pass — 2026-09-23

The current visual hypothesis is now centralized in
`src/game/strategy-map-calibration.js` instead of scattered scene magic numbers.
Inspection density moved from 1.18× to 1.24×, the inspection cursor is now square
(18×18 logical), and the upper-left plaque is reduced to 72×22 logical. Fort scale
is intentionally held near the previous effective footprint while mountains/hills and
villages gain slightly more presence. These values remain calibration hypotheses until
additional direct target frames can be measured.

### Structural reset implementation note — 2026-09-22

The first code pass now makes the root inspection state map-first at 320×224 logical
coverage, suppresses the legacy bottom instruction panel there, and removes the
provisional adjacency graph from both local and full-map presentation. A presentation-only
1.18× inspection camera calibration now increases target-frame information density
without mutating world coordinates. Target inspection rendering also uses one earth/green
vector language for mountains, hills, forts, villages, army flags and cursor rather than
mixing unrelated raster families. The river keeps the same provisional center path but
now has a broader, lightly irregular bank silhouette. Exact camera ratios, landmark
bounding boxes and canonical river/world geometry remain open until more target frames
are measured.

### Map runtime asset convergence — 2026-09-24

The strategic map runtime is vector/procedural-only across inspection, command, march
and full-map presentation. Historical map WebP files, generated base64 sources,
manifest entries, production specs and the retired terrain-style selector have been
physically removed from the production tree.

The asset checker now rejects any reintroduction of `map.*` raster manifest/spec/
generated entries or a recreated `public/assets/map` directory while
`policy.mapRuntime` is `vector`. UI frames/icons remain independent raster assets.

# Parity Roadmap v0.2

## Definition of "1:1 HD"

This project separates three things that were previously mixed together:

1. **Reference geometry** — original MD screen space (`320×224`).
2. **Rendered resolution** — adaptive HD backing canvas: 6× baseline, display-size/DPR aware, capped at 10×.
3. **Assets** — clean-room high-resolution redraws or user-supplied licensed assets.

Therefore "1:1" means the flow, geometry, input semantics, timing and rules are measured against the original, while the browser output is allowed to be substantially sharper than an emulator screenshot.

## Visual gates

Before a screen is marked parity-complete it needs:

- reference screenshot / manual page identifier;
- measured logical bounding boxes in 320×224 coordinates;
- text inventory and language variant;
- D-pad / A / B / C / START input mapping;
- deterministic browser QA URL;
- screenshot diff notes;
- remaining intentional deviations;
- raster assets must meet the effective on-screen pixel-density requirement for the current HD scale; a `ready` manifest flag alone is not sufficient.

## Current sequence

### Gate A — Initial setup

- [x] Single-screen structure instead of modern wizard pages.
- [x] Scenario years 189 / 200 / 215.
- [x] Beginner / intermediate / advanced difficulty.
- [x] Animation display toggle.
- [x] Text speed selector.
- [x] Seven selectable rulers.
- [x] Up to three human rulers.
- [ ] Exact Traditional Chinese strings from a clean official HK screenshot.
- [ ] Exact column widths, font metrics and cursor animation by screenshot measurement.

### Gate B — Main screen / inspection

- [x] 40-node runtime map scaffold, explicitly quarantined as non-canonical.
- [x] Chinese-ROM canonical 40-city identity set is protected separately with an automated mismatch guard.
- [x] Separate canonical map geometry from scenario ownership/economy so 189 state cannot leak into 200/215.
- [ ] Replace runtime scaffold identities / coordinates with verified Chinese-ROM map geometry.
- [ ] Replace 189 ownership with a source-backed scenario start-state.
- [x] Free map cursor.
- [x] Blank-map C opens domestic / diplomacy / military command.
- [x] Category selection returns to map to choose an owned city.
- [x] Original command vocabulary restored.
- [x] Odd-month inspection / even-month march state machine.
- [ ] Exact 40-city coordinates, villages and spatial layout from original Chinese-ROM/manual evidence.
- [ ] Calibrate 189 starting gold / food / troops / development / rule / defense / training independently from map coordinates.
- [ ] Verify exact officer-to-city placement for the 189 opening state.
- [ ] Capture independent 200 and 215 ownership/start-state evidence; never inherit 189.
- [x] Transport destination targeting and original three fixed payload choices.
- [x] Transport interception trigger is modeled as same-cell overlap, distinct from enemy-army adjacency.
- [ ] Transport-unit route/speed/delivery lifecycle, villages and supply routes.
- [ ] Exact status panels and page-switch timing.

### Gate C — March / battle

- [x] March starts from an owned city.
- [x] Route is visible before confirmation.
- [x] Enemy city enters evidence-backed siege battle preparation; direct pre-battle duel shortcut is retired.
- [x] Playable duel movement / attack / guard QA slice, isolated from strategic outcomes until consequence rules are calibrated.
- [ ] Free marching movement parity.
- [~] Village supply command flow now uses verified map-profile village coordinates and the documented weapon/rice/heal menu; prices/effects and occupation remain uncalibrated.
- [ ] Supply interception and village occupation.
- [x] Battle speed choices and the documented 15-squad-per-unit ceiling are modeled.
- [x] Field-battle A/B/C window semantics and command families are modeled as an evidence-backed contract.
- [x] Adjacent enemy-army attack now immediately enters a persistent field-battle runtime scene and survives save/load.
- [x] Observed 30-day battle carryover boundary is modeled separately from manual-confirmed rules.
- [~] Field-battle command runtime now matches the documented command/tactic hierarchy and persists across reload; exact squad formation, movement speed, tactic success and damage remain uncalibrated.
- [ ] Exact formation allocation screen and real-time battle movement/combat rules.
- [~] Siege now has persistent speed / formation / attack-intent phases and preserves a defense snapshot; exact defense reduction and entry-battle probability remain uncalibrated.
- [ ] Siege and duel frame-level parity.

## Copyright / clean-room line

The repository does not distribute ROM dumps or extracted Sega artwork/audio. When exact copyrighted raster/audio is required for visual comparison, it is treated as a reference only; production assets must be redrawn, generated as original replacements, or supplied by the user with appropriate rights.


### 2026-10-09 — integrity and scenario readiness

- [x] Block march/supply operations at the domain layer while pending combat exists.
- [x] Distinguish stored-save presence from loadability before overwriting data.
- [x] Reject mismatched map/scenario/year save provenance while migrating legacy 189 scaffold tags.
- [x] Recover active field/siege army statuses from validated conflict references.
- [x] Bound new march drafts by the city's remaining garrison.
- [x] Generalize canonical 189/200/215 start-state construction with STRICT per-year evidence gates.
- [x] Make Setup readiness for canonical geometry depend on independent scenario evidence.
- [x] Roll back in-memory newGame on failed localStorage persistence.
- [ ] Acquire direct Chinese-ROM 189 map/start-state captures and original rules.
- [ ] Acquire independent 200/215 opening snapshots before enabling either production scenario.
- [ ] Calibrate battle effects, victory/consequences, field-battle timing and strategic AI.


### 2026-10-09 — Formation and battle command safety

- [x] Shared interactive field/siege formation drafts with named officers,
  infantry/cavalry/archer inputs, and a strict 15-squad upper bound
  on the engineering preview.
- [x] Confirmed draft and partially edited draft survive P/Continue saves;
  source-backed officer roster and numeric bounds are enforced on restore.
- [x] Deterministic editable and review QA entrypoints for both battle types.
- [x] Atomic battle command/ambush/day increments and siege-attack intents,
  with rollback on browser storage errors.
- [ ] Exact original-game squad allocation numbers, martial-rank constraints
  and troop/squad conversion per officer.
- [ ] Source-confirmed squad position, actual movement, contact,
  damage, battle winner and post-battle transfer.

### Information browser command-context integrity

- [x] Preserve the source city when opening the repeatable 情報 command from domestic, diplomacy or military menus; inspecting another city's status/officer list must not replace the command target on exit.
- [x] Return to owned-city targeting if the original source is no longer owned. This is an interaction integrity fix, not a new original-game rule or economy effect.


### March and battle entry integrity

- [x] Atomic standalone march stepping, including storage-failure rollback of all army movement and ration fields.
- [x] Reject new field/siege encounters outside the march phase and preserve uninitialized army state on rejected entry.
- [ ] Calibrate actual battle effects and original movement timing from direct target-edition evidence.

### Duel horizontal movement

- [x] Implement a scrolling duel arena with world-space fighters and fixed HUD.
- [ ] Measure original arena width, camera behavior and weapon-dependent movement.
- [ ] Integrate duels into the field battle lifecycle only with source-backed consequences.

### Duel weapon-selection flow

- [x] Add a weapon-selection stage before control-mode choice in the isolated
  duel QA; no synthetic equipment enters production campaigns.
- [ ] Verify Chinese-edition weapon names, officer inventories, weapon
  selection controls/layout, and strength/weight effects from direct captures.
- [ ] Connect calibrated inventories and duel results to the strategic battle.


### Field battle destination continuity

- [x] Retain last recorded destinations for each named participant across
  subsequent orders, day boundaries and save/load; expose in the move picker.
- [ ] Calibrate actual persistent movement, arrival, cancellation by other
  orders, and interactions with terrain/combat from Chinese-edition evidence.

### Automatic duel player command control

- [x] HK manual pp. 34–36 confirms that automatic duels still accept player
  commands. A opens the shared command menu; C confirms. Automatic
  simulation no longer starves the input queue.
- [ ] Calibrate actual weapon effects, manual directional defence, command
  timing and consequences before connecting the duel to the strategic battle.

### Close unit-combat formation selection
- [x] Isolated normal-speed five-slot selection preview; left/right and C follow HK manual pp. 32–33. Fast speed cannot select formations.
- [ ] Measure the five original formations and their order, integrate the close unit-combat contact transition and individual squad commands, and apply verified battle effects.

### Siege commander preparation
- [x] Production siege allocation review can select and persist a named attacker commander as an unapplied preview; legacy saves remain compatible.
- [ ] Capture original headquarters placement and map-specific deployment points; implement commander movement, defeat and prisoner consequences only after calibration.

### Siege read-only battle inspection
- [x] Active siege A compares known army strength; START opens a participant roster and C displays unknown-safe officer status. B closes inspection without aborting or issuing an attack.
- [ ] Replace provisional roster selection with original spatial cursor targeting on either side; calibrate defender roster, officer values and battle geometry.
- [ ] Enforce documented one-order-per-unit-per-day in a named unit/day runtime, not a global attack limit.

### Siege unit/day command limit

- [x] Production siege C opens a named-unit command picker, preserving A/START inspection and B cancellation.
- [x] Enforce one recorded attack intent per named attacker per preview day, persist the usage ledger, and permit different units to receive orders on the same day.
- [x] Explicit engineering day advance and rollback on failed storage; legacy anonymous attack counts are not retroactively assigned.
- [ ] Calibrate physical unit identity/selection, other order types, day timing, movement and combat effects. No actual siege resolution or original clock is claimed.


### Siege headquarters logistics projection

- [x] Read actual attacking army funds and provisions in preparation/strength inspection, with separate commander role and no invented camp position or duplicate resource ownership.
- [ ] Capture map-specific deployment triangles, headquarters placement, commander movement and combat-driven resource consumption; implement physical deployment and defeat only when verified.

### Siege monthly boundary

- [x] Manual-confirmed monthly carryover rule is represented by a bounded engineering preview sharing the field-battle day-30 stop. No unlimited attack-day loop, no fabricated result; save/Continue retains the unresolved siege. A toggles strength inspection.
- [ ] Implement actual strategic intermission/resumption and original clock only after controlled Chinese-edition observations. The exact siege day cutoff is not established by the manual.

### Siege movement intent
- [x] Reuse the field move cursor for named siege units; move and attack share the one-order-per-unit/day budget. Drafts and last destinations persist without moving troops.
- [ ] Calibrate actual unit selection, map cells, deployment, movement/contact and cross-month resumption; the provisional cursor is not original geometry.

### Battle-map visual reference acquisition
- [x] Inspect Chinese-language battle frame from the 2010 PIXNET article and corroborating Japanese-language battle frame. Use compact flag silhouette and upper-right day plaque in the active field-battle scaffold; retain explicit side-proxy labels, not invented unit IDs.
- [ ] Measure map-specific terrain, deployment markers, unit identity, camera travel and successive movement/contact frames; one still does not establish any simulation rule.

### Tactical movement observation acquisition
- [x] Local two-frame capture and camera-translation rejection using two stationary landmarks; export unverified native-pixel observations only.
- [ ] Collect repeatable Chinese-edition movement and contact pairs and measure the original clock before enabling real tactical simulation.

### Field command admission integrity
- [x] Enforce existing phase, contact, retreat and tactic conditions at command commit, not only at the UI; reject incomplete saved orders and keep saved end barriers. Unknown troop counts do not activate ambush.
- [ ] Replace provisional condition flags with calibrated tactical entity/terrain/range inputs and actual battle effects.

### Resumed march execution integrity
- [x] Validate active routes and ration inputs before any army moves; zero elapsed movement preserves previous starvation state.
- [ ] Calibrate return-to-city, stationary army provisions, actual movement timing and starvation consequences from direct target-edition observations.

### Overlapping army selection and split execution
- [x] Cycle individual same-position friendly armies in the command menu; split reroutes only the selected existing army and rechecks stack eligibility at commit.
- [ ] Measure original grouping/split controls and actual movement timing; no new troop division or original geometry is inferred.

### March read-only lookup integrity
- [x] Keep army selection and map rendering independent of mutable march initialization; preserve absent ledgers and existing army ID sequences.

### Army identity and legacy dispatch integrity
- [x] Reject ambiguous army IDs on save load and before dispatch; preserve raw saves and existing references.
- [x] Derive the next generated ID from both the stored sequence and issued IDs, without reusing an active ID or debiting resources on failure. Legacy missing/stale counters remain loadable.

### City dispatch beneath army markers
- [x] Preserve access to the existing named-officer dispatch workflow when a friendly army obscures an owned city; the previous army and its resources remain independent.
- [ ] Verify original city/army overlap selection controls from target-edition frames; the additional navigation row is an engineering convention.

### Encounter and completed-route integrity
- [x] Share field encounter position validation between discovery and commit; reject malformed army coordinates in siege entry, preserve ration history at a restored final route node, and keep battle cancellation independent of ID initialization.
- [ ] Calibrate original encounter timing, stationary rations and battle consequences from target-edition evidence.

### Stationed officer read model
- [x] Keep the verified city roster and visible country officer count consistent with named officers deployed on the strategy map; preserve opening assignments and unverified scaffold behavior.
- [ ] Calibrate original驻城／出陣 display, return-to-city and officer reassignment effects from Chinese-edition frames.

### Transport source and resource integrity
- [x] Revalidate source city membership and ownership throughout transport targeting and load selection; discard stale drafts, reject malformed balances, and preserve campaign resources.
- [ ] Capture allied vs. hostile overlap and the destination of seized cargo; do not treat the preview as a dispatched transport unit.

### Manual-backed information navigation
- [x] Restore directional full-map cursor browsing (HK manual p.15), reusing the current map cursor and provisional navigation step; START/B return without issuing a command or changing resources.
- [x] Restore UP/DOWN officer-status browsing (HK manual pp.18–19) against the same roster as the list; returning preserves the selected officer and unknown values remain unknown.
- [ ] Measure the original full-map cursor step, inset geometry, camera on return, officer list boundary behavior, and exact status-screen copy from direct Chinese-edition frames. The manual's indexed text confirms navigation but its scan was not accessible for frame measurement.

### Country overview field ordering and map navigation
- [x] HK manual p.14 documents horizontal/vertical list selection, A/C field ordering and A/C on a country name returning to its map location. Restore these on the survey overview, retaining the separate 情報 command's existing drilldown and source-city restoration.
- [x] Sort only the visible projection, keep unknown values last, and retain the selected city across reordering without modifying campaign data.
- [ ] Measure original column layout, sort direction/toggle/ties, cursor behavior after sorting and map return camera from direct HK/Chinese-edition frames. The deterministic descending-first sort and one-column-per-step interaction are provisional; indexed manual text confirms the actions but the page scan request returned HTTP 403.

### Manual-backed country status scrolling
- [x] Restore the HK manual pp.16–17 country-status field sequence and UP/DOWN scrolling in survey and explicit 情報 browsing. C opens the officer list, A remains unused, and B restores the originating view. Opening a new country resets the scroll; returning from its officer list retains it.
- [x] Project existing runtime balances and known officer count without inventing the missing governor, debt, civilian population or agricultural ratio. The right-side panel and six visible rows are provisional presentation choices, not measured target geometry.
- [ ] Verify original scroll increment, field layout, values and font metrics against direct Chinese-edition frames. Indexed text confirms the controls, but the page image request remains HTTP 403.

### In-game presentation settings
- [x] Restore the basic command menu A entry (HK manual pp.6–7,20–21) to animation/display-speed settings; C commits, B cancels, and category selection is preserved.
- [x] Persist both values atomically, with provisional strategic message reveal speed. Animation configuration is stored, not yet connected to original command cutscenes.
- [ ] Measure original layout, input, cadence and cutscene behavior against direct target frames.

### Manual-backed inspection end confirmation
- [x] HK manual pp.22–23 documents affirmative confirmation before advancing the ruler/phase. All three explicit inspection 結束 entries now require C on 是; B or 否 preserves the command context and does not advance the calendar or write the save.
- [x] Preserve the existing last-human save prompt and return to the command menu if cancelled. The engineering START shortcut is unchanged.
- [ ] Measure original prompt copy, layout, initial selection and save/confirmation sequencing from direct target frames.

### Recruitment preparation (HK manual p.23)
- [x] Production 軍備／徵兵 opens a read-only hundred-person amount draft followed by named officer selection, with B back/cancel and live source/roster validation. No resources or officer assignments change.
- [ ] Capture actual cost at multiple amounts, population and maximum rules, active/reserve balances and individual officer capacity/transfer behavior. The indexed example shows 1000 recruits and 1000 gold, but does not establish a general cost formula. The draft shortcuts and maximum are provisional engineering limits only; no recruitment or soldier allocation is executed.

### Officer-only march
- [x] Allow a named officer to depart with zero soldiers through the existing persistent march workflow, corroborated by Chinese and Japanese player reports. Preserve the positive-allocation engineering garrison guard and apply existing officer ration accounting; no soldier debit for zero allocation.
- [ ] Verify original zero-soldier dispatch eligibility, experience, starvation consequences, transport interception and combat in direct Chinese-edition captures.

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

### Recurring development/welfare configuration (HK manual pp.20–21)
- [x] Persist named officer and monthly budget per city and command; reopen with the previous configuration. Confirm only during the domestic phase; cancel without writing; rollback on save failure. Keep scaffold roster provenance explicit.
- [ ] Execute recurring monthly settlements, officer exclusivity, cancellation/suspension, affordability and verified effects. Stored plans are explicitly configured-unapplied and neither debit funds nor restrict non-recurring commands.

### Recurring military defense configuration (HK manual pp.22–23)
- [x] Defense can recur monthly according to the HK manual. Reuse the officer/budget configuration draft in the military command group; persist and reopen an unapplied plan independently of development and welfare. Validate the matching category at commit.
- [ ] Verify the actual defense actor/budget controls, settlement, exclusive officer eligibility, cancellation and defensive effects. The shared input flow is an engineering projection; no funds, defense, officers or other campaign values are changed by the plan.

### Annual tax calendar milestone (HK manual pp.20–21)
- [x] Represent April gold income and October rice harvest as explicitly blocked/unapplied milestones on strategic month entry, without resource mutation; report only on the final human turn and roll back the log on failed persistence.
- [ ] Execute actual annual tax settlement after controlled Chinese-edition observations; see the sample matrix in docs/TAX_RATE_PARITY_V1.md. The 45 governance threshold is a community lead only, not a calibrated rule.


### Named-officer garrison constraint

- [x] Chinese-edition community play report (2011-03-02, https://www.ptt.cc/bbs/Old-Games/M.1299062635.A.D94.html) describes leaving at least one officer to guard a city. Enforce this at named dispatch against verified city placement, including officers already deployed. In the provisional map, prevent exhausting the known faction roster without inferring a city's actual garrison. Show the limit in the production picker; a rejected dispatch does not consume troops, supplies, funds or army IDs.
- [ ] Verify exact governor/ruler eligibility and the city-local rule in original Chinese-edition frames. The scaffold faction-wide guard and picker behavior are engineering approximations, not measured original controls. Existing troop and anonymous legacy constraints remain separate.

### Recurring configuration removal
- [x] Reopen an existing plan with a management screen; explicitly confirm removal even with no funds or no eligible officer. Validate the reviewed snapshot and phase/category/ownership; preserve other plans and rollback failed saves. This is engineering lifecycle completion for configured-unapplied plans, not a calibrated original release action.
- [ ] Confirm original release controls and eligibility and implement actual recurring execution/occupation only with target-edition evidence.

### Exclusive recurring configuration slots
- [x] The 2023 Japanese play log reports distinct assigned development/welfare officers and exclusive ongoing duties. Reject a second recurring configuration for the same named officer across the owner's cities, including defense as an engineering consistency guard. Reuse live validation at review/commit, permit editing the same slot and release on removal. Ignore former-owner plans; preserve legacy duplicates for explicit repair rather than discard player data.
- [ ] Verify Chinese-edition exclusive-duty scope (including defense), whether marching is blocked or releases an assignment, and monthly budget/settlement rules. Configuration exclusivity is not evidence of actual monthly execution.


### Narrow empty-city occupation (cross-edition play reports)
- [x] On source-backed canonical scenarios only, a newly completed exact-endpoint march with one named non-ruler officer and no soldiers may occupy an uncontested neutral city with explicitly zero gold, rice, troops and officers. Move the real roster row and remaining carried gold/rice into the city, remove the army, and preserve the remaining home garrison. City records are replaced atomically with march state; both save-failure paths roll back. No original opening evidence files are modified.
- [ ] Verify Chinese-edition arrival/contact geometry, occupation timing, contested arrivals, ruler/governor roles, nonempty neutral balances, troops, and other city fields. The current scaffold is deliberately excluded; this slice becomes playable when canonical map and scenario gates are satisfied. Endpoint rules and transfer of remaining rather than initial cargo are engineering projections, not measured target behavior.


### Canonical arrival regression and coordinate-space integrity
- [x] Align the isolated empty-city test scenario's Liu ownership with its actual named-officer assignments; keep the shared synthetic fixtures and production evidence unchanged. Add a contested arrival resource-conservation regression.
- [x] Mark canonical compiled city coordinates as world-space and avoid applying the legacy logical-to-world multiplier a second time. This protects map navigation, march endpoints and city contact near the world edge; scaffold coordinates retain their existing conversion.
- [ ] Direct target captures and canonical activation remain blocked; no original geometry is inferred from this engineering fix.

### Narrow home cargo return (engineering conservation projection)

- [x] On a source-backed canonical scenario only, a newly completed, unique and uncontested exact-home endpoint can release one named non-ruler officer with zero troops and return remaining carried gold/rice to the still-owned departure city. The roster remains unchanged. Reject invalid/overflowing balances, duplicate officers, shared endpoints and active recurring assignments; preserve cargo in waiting armies when blocked. Both persistence paths restore original city and army references on failed writes. Scaffold and existing no-cargo return behavior remain unchanged.
- [ ] Direct Chinese-edition cargo-return amounts, timing, officer health/experience, positive troop return and other-city arrival are not calibrated. This is a conservative ledger closure, not original-game proof or a reason to enable the canonical gates.

### Narrow canonical transport lifecycle (engineering projection)

- [x] Dispatch the three documented fixed cargo choices between directly connected owned canonical cities, atomically debit the source and retain a separate persistent transport ledger. Show provisional cargo markers and credit intact cargo only on completed uncontested routes. The final human's even-month transaction advances transports; save failure restores all ledgers and calendar. Legacy/scaffold transport remains a no-debit preview.
- [ ] Verify original transport path, movement rate and timing, simultaneous encounters, destination ownership changes, allied status and captured cargo recipient. Straight bounded interpolation and two route nodes/day are explicit engineering projections; any opposing army in the movement window conservatively holds cargo instead of fabricating a capture. Canonical activation remains blocked.

### Transport spatial contact guard

- [x] Replace the global opposing-army freeze with a conservative swept-path guard in the existing final-human movement transaction. Use actual before/after march snapshots, including removed arrivals. Disjoint paths permit delivery; potential crossing or overlap retains cargo at its previous position without loot, and malformed or missing movement observations fail closed.
- [ ] Measure synchronous original movement and exact same-cell interception timing, alliance exceptions, cargo recipient and transfer quantities. Segment bounding rectangles deliberately over-approximate contact across the entire window; they are not the original game's collision rule. Canonical activation remains blocked.

### Narrow stationary transport interception (engineering conservation projection)

- [x] Chinese and Japanese guides corroborate that an overlapping foreign transport can be raided for gold and rice. For the canonical runtime only, an already-overlapping intermediate route point with exactly one stationary opposing waiting army and a complete uncontested march observation now transfers intact cargo to that army and removes the convoy. Copy the army ledger inside the existing monthly transaction; log the provisional settlement, protect overflow and roll back on failed saves.
- [ ] The recipient ledger, amount, precise timing, alliance exceptions, moving contact and city/endpoint raids still require direct Chinese-edition captures. Current cross-faction opposition and transfer of intact cargo are engineering projections, not measured original rules. Ambiguous contacts remain held and canonical activation remains blocked.

### Canonical route endpoint reachability
- [x] Canonical cursor uses domain world bounds and exact city hits take precedence over nearby markers. A during route editing explicitly adds a unique nearest city/village endpoint within one existing route step, with B undo and C confirmation. Test the production scene through actual empty-city occupation rather than constructing a route only in the domain test.
- [ ] Measure original cursor grid, landmark contact and input mapping. The A shortcut and exact endpoint are engineering conventions, not calibrated original controls. Canonical data and production activation remain blocked.

### Canonical landmark projection integrity
- [x] Share rounded world-coordinate projection at evidence admission and runtime construction. Reject source points that round outside the exclusive world bounds; block distinct cities or duplicate villages that collapse to one runtime coordinate even across evidence spaces. The audit and CI expose projected city conflicts before compilation or activation.
- [ ] Record and resolve actual target-edition coordinates; no source observations or default map activation changed. This is a runtime representability constraint, not a claim that original markers cannot overlap.

### City / village endpoint identity integrity
- [x] Reject cross-type collisions after world-space projection. A route node contains coordinates only; allowing a city and a village to occupy the same node could confuse occupation/return and village supply. Audit and CI report the conflicting coordinate; the geometry gate blocks activation without modifying observations. Adjacent distinct integer endpoints remain valid.
- [ ] If original captures show coincident markers, measure the original selection and arrival semantics before supporting them. This constraint protects the current engineering model, not a claim about original map geometry. No original evidence or default activation changed.


### Canonical zero-balance home return integrity

- [x] Canonical officer-only home arrivals now use one guarded settlement path after all march movement, including arrivals whose provisions are exactly exhausted. Zero remaining cargo no longer bypasses the source-backed scenario, unique endpoint, single non-ruler officer, roster uniqueness, competing army, recurring assignment or safe-balance guards. Preserve city records when no cargo is transferred; retain blocked armies at the endpoint. The legacy scaffold no-cargo return remains unchanged. Both persistence paths keep rollback coverage.
- [ ] Positive troop return, other-owned-city relocation, starvation consequences and exact Chinese-edition arrival/contact rules remain uncalibrated. This is a consistency fix for the existing conservative projection, not a new original-game rule or a canonical activation change.


### Narrow fed troop home return (engineering conservation projection)

- [x] On the existing canonical-only single non-ruler home-return path, credit the current positive troop balance and remaining gold/rice once if no starvation has been recorded. Validate the garrison balance and safe integer sum; retain all existing roster, ownership, assignment and contact guards. Keep ambiguous or starved armies waiting. Both persistence paths retain rollback; scaffold and empty-city occupation are unchanged.
- [ ] Original active/reserve allocation, starvation casualties, multi-officer and other-city arrivals remain uncalibrated. This is ledger conservation, not original-game proof; production canonical activation remains blocked.


### Canonical owned-city arrivals (engineering conservation projection)

- [x] Generalize the guarded home settlement to multiple named non-ruler officers, and permit a newly completed route ending exactly at another still-owned canonical city to relocate those existing officer rows and credit remaining gold/rice and the current fed troop balance once. Preserve the source garrison, unique roster identities, existing assignments and contested-endpoint guards; use copy-on-write for both persistence paths. Scaffold return and neutral occupation are unchanged.
- [ ] Verify original Chinese-edition owned-city arrival, troop allocation, officer roles, timing and the separate inspection 調動 command. The 2024 Chinese recorded-play series (https://www.bilibili.com/video/BV1i4421F7cq/, 195 and 197 segments) is a relocation observation lead, not proof of this exact march rule. No production evidence or activation changed.


### Narrow inspection officer transfer (engineering conservation projection)

- [x] HK manual pp.16–19 describes city soldiers as the sum of officer-assigned and unassigned soldiers; the command menu documents 調動, but its exact effects and timing are not established. In a source-backed canonical campaign, only an owned source with explicitly zero city soldiers may immediately relocate one stationed non-ruler officer to another owned city after review. Recheck domestic phase/category, conflict, unique roster, deployment, recurring assignments and remaining garrison; retain the original officer row, leave all resource balances and calendar unchanged and save atomically. The provisional result is labeled in the production scene. Unsupported scenario provenance remains preview-only; positive source soldiers block settlement rather than inventing individual allocations.
- [ ] Capture original Chinese-edition 調動 timing, governor/ruler eligibility, soldier accompaniment, costs and other city effects. No original observations or activation gates changed; zero-soldier eligibility and immediate application are conservative engineering restrictions, not measured original rules. Manual: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf (indexed text accessible; screenshot fetch returned HTTP 403).


### City / officer troop accounting read model (engineering derivation)

- [x] Model the existing city total separately from officer-assigned and unassigned balances. In source-backed canonical cities with a complete, consistent roster, a zero total implies zero assigned/unassigned and zero for each stationed officer; a positive total with an empty roster and no departing army reference is entirely unassigned. All other positive splits stay unknown. Reject inconsistent or duplicated roster identities and exclude deployed officers; never distribute soldiers by guessing.
- [x] Wire the read model to the production officer-status and recruitment recipient screens. Keep active/reserve counts, officer capacity, costs and all other uncalibrated attributes unknown. No save schema, aggregate resource mutation, or canonical activation changes.
- [ ] Capture actual officer assignments, active/reserve semantics and recruitment cost/redistribution controls in the Chinese edition; implement the writable ledger and its march/transfer/battle lifecycle only once the data contract is supported. These arithmetic deductions are not original-game measurements.


### Persisted known-zero officer balances (engineering conservation projection)

- [x] A reviewed canonical inspection transfer preserves a provably zero-soldier officer's balance in a positive-troop destination, without guessing the other officers' allocations. A later transfer may use that known zero even when the source city has soldiers; existing garrison, ownership, duty and deployment guards remain. Persist the partial ledger atomically, validate its shape on load, and invalidate it on march dispatch or city arrival/occupation where allocation cannot be established. Unknown positive individual balances, active/reserve categories and actual recruitment remain uncalibrated.
- [ ] Collect direct Chinese-edition individual soldier assignments, redistribution and recruitment outcomes before enabling positive individual allocations. No production canonical activation or original evidence changes.


### Fed officer-only relocation and destination troop accounting

- [x] Extend the existing canonical owned-city arrival transaction: a fed zero-troop army arriving at another owned positive-troop city records the arriving officers as known-zero and preserves valid known-zero destination balances, provided there is no other destination-linked army. No city soldiers are created or redistributed. Starved arrivals, positive troop arrivals, invalid ledgers and active destination dispatches do not establish a new allocation ledger. Validate persisted zero records even in arithmetically trivial city states. Cover rollback, reload and guarded cases.
- [ ] Original individual allocation/capacity, recruitment cost, and active/reserve semantics remain uncalibrated. HK manual p.23 confirms adjustment after recruitment; Chinese and Japanese community training reports describe removing and returning soldiers (https://zhidao.baidu.com/question/589166069091354725.html and https://wazap.com/cheat/経済的に訓練する/4309/), but do not establish exact costs or limits. This is an engineering ledger projection only; canonical activation is unchanged.

### Narrow existing-soldier allocation (engineering conservation projection)

- [x] In a canonical source-backed military inspection with a complete known stationary roster/split, allocate existing unassigned soldiers to a selected officer or release that officer's soldiers back to the unassigned pool. A separate complete explicit ledger stores exact nonnegative balances, validates roster membership and total, rejects stale reviews, and persists atomically. Existing march and relocation invalidation paths discard the complete ledger whenever assignment effects are unknown. A provisional A shortcut from the recruitment amount screen exposes the adjustment; it never purchases recruits, debits gold, or changes total city troops. Unknown splits remain blocked. Tests cover conservation, rollback and malformed or stale data.
- [ ] Calibrate original allocation controls, individual capacity, active/reserve distinctions, recruitment costs, and preservation through troop-bearing dispatch/relocation. No production canonical activation or source evidence changed; this is not original-game parity proof.

### Narrow assigned-soldier inspection transfer (engineering conservation projection)

- [x] A reviewed canonical domestic transfer may relocate a known positive personal soldier balance only when both city splits are complete and no linked army is deployed. Transfer the exact reviewed balance with the real officer row, preserve both unassigned pools, other explicit balances and city gold/rice, reject stale amounts and unsafe sums, and save atomically. Zero-balance transfers also preserve existing complete explicit allocations. The review displays the soldier count; legacy unknown splits remain blocked. Regressions cover reload, stale and blocked settlement, and storage rollback.
- [ ] The Chinese-edition transfer timing, accompanying soldier behavior, costs, eligibility and capacity remain uncalibrated. This is a provisional conservation transaction, not original-game proof. No original evidence or default canonical activation changed.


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

### Officer morale and training preparation

- [x] Model optional explicit nonnegative integer morale on the officer row, independently of city training and troop allocation. Unknown values remain unknown; validate optional persisted values, preserve legacy saves, and expose stationed runtime values in the officer-status panel. This is a storage shape, not an original numeric range.
- [x] Military training opens a read-only officer picker with current personal troops, morale, treasury and explicit unknown cost/gain. Refresh live roster and ownership at input time; cancellation and blocked confirmation do not write resources or morale. The UI is a provisional observation aid.
- [ ] Capture Chinese-edition training selection, costs (including zero soldiers), morale increments and cap, effects on attack, and original timing before enabling actual settlement. Chinese guide https://www.sohu.com/a/338382887_120303910 and Japanese reports https://uw.netlify.app/details/md/173 and https://wazap.com/cheat/経済的に訓練する/4309/ corroborate personal morale surviving troop reassignment, but differ on zero-soldier cost. No new formula, initial values, or canonical activation is claimed.

### Known deployed officer status in siege inspection

- [x] Production siege participant inspection reads an explicitly recorded personal morale value from the uniquely matched deployed officer's live source roster in a source-backed canonical campaign. Exact positive dispatch snapshots may also display personal troop counts only when the army total, conflict snapshot, complete residual city ledger and non-starvation guards still agree. The read-only projection survives legacy name-only conflicts by leaving unknown values blank; no aggregate morale or attack calculation is inferred. No new defender participants, tactical effects, source evidence or default canonical activation are introduced.
- [ ] Direct Chinese-edition morale/attack formulas, tactical casualties, defender participation and recruitment/training costs remain uncalibrated.

### Known deployed officer status in field inspection

- [x] Share the deployed-officer read model with siege and inspect both named field armies using their own persistent army IDs, origins and factions. Explicit personal morale and unchanged exact troop balances are shown only when the canonical provenance and identity/ledger guards pass. Legacy name-only conflicts, stale identities and unverified values stay unknown. A opens the existing strength window; C drills down to the recorded officer roster and individual status, B returns without saving or issuing orders. This drilldown is an engineering navigation convention, not measured original input.
- [ ] Original tactical selection geometry, morale/attack effects, individual casualties, training and recruitment costs still require direct Chinese-edition observations. No canonical activation, combat formula or source evidence changed.

### Military command numerical observation audit

- [x] Add an independent target-edition capture protocol, empty JSON template and CLI for training/recruitment measurements. Compare signed resource and personal-attribute deltas, reject duplicate after frames and malformed/unverified/wrong-edition records, and surface conflicting repeat results instead of averaging them. The report does not authorize runtime formula activation. No actual Chinese-edition captures are included.
- [ ] Capture controlled original-game training/recruitment cases (see docs/MILITARY_OBSERVATION_CAPTURE.md), including other side effects and eligibility; calibrate settlement before changing the production campaign. No original evidence or canonical activation changes.


### Fed officer-only arrival preserves explicit destination balances

- [x] A fed zero-soldier relocation to another source-backed owned city with a complete stationary explicit allocation no longer downgrades that allocation to a partial known-zero ledger. Keep every existing personal balance and its persisted row order, append zero balances for the arriving officers, and retain the destination's unassigned pool. Both persistence paths roll back on failure; save/reload and starvation/linked-army guards are covered. The source ledger remains conservative, and no recruitment, training, combat formula or canonical activation is changed.
- [ ] Original zero-soldier arrival and reassignment behavior remains to be measured in the Chinese edition; this is conservation of the existing runtime model, not a new verified original rule.

### Field battle daily provisions (engineering settlement on documented rule)

- [x] The Japanese manual p.24 explicitly applies the daily soldier/100 + officer-count ration to battles as well as marching (https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf#page=24). Production field battle now debits both uniquely matched persistent engaged armies once per explicit closed-day transition, reusing the existing march ration rounding. Track shortages in the existing starvation ledger; no invented casualty or HP effects. Day and both resource balances commit in one save, with rollback and no partial debit for legacy or ambiguous participants. The 30-day preview barrier remains intact. Tests cover missing/stale data, exact debits, reload, and save failure.
- [ ] The Chinese-edition actual clock, rounding, siege defender provision ownership, starvation casualties, HP effects, and monthly continuation require direct observation. Manual page image fetch returned HTTP 403; this is an engineering day-settlement projection based on indexed manual text, not full tactical parity. No default canonical activation changes.


### Siege attacking-army daily provisions (engineering settlement)

- [x] Reuse the documented march/battle daily ration in the explicit siege-day transaction for the uniquely identified besieging army. Debit its carried rice, record shortages without fabricating casualties, and persist the day/order reset and army ledger atomically. Retain the day-30 preview barrier; do not back-charge legacy days. Missing, stale or ambiguous records advance the existing preview without a debit. The defender city and other armies are unchanged because the original defending resource owner is uncalibrated. Regression coverage includes save failure, reload, day boundary and production order-menu wiring.
- [ ] Verify Chinese-edition siege timing, defender logistics, starvation casualties and actual cross-month continuation. This is a conservative engineering settlement, not calibrated siege parity. No original evidence or canonical activation changed.

### Single-human battle intermission and continuation (engineering projection)

- [x] At the existing day-30 field or siege barrier, explicitly park a fully identified single-human encounter, finish the ordinary march month, preserve engaged/besieging army identities through the inspection month and save/reload, and automatically resume the same encounter on the following march month. Retain formations, speed, recorded destinations and carried resources; reset per-day orders, increment the segment number, and perform no additional ration debit at the transition itself. Invalid or ambiguous paused saves fail closed; failed suspension or resumption rolls back with the calendar. START (field) / C (siege) are provisional controls.
- [ ] Original intermission timing, multi-human ordering, defender logistics, actual battlefield positions, damage and victory remain uncalibrated. No original evidence or canonical activation changed.


### Named field tactical movement preview (engineering projection)

- [x] An explicit move with complete distinct named rosters initializes isolated logical-canvas units. Each closed-day transition advances attacking units one orthogonal input-grid step toward individual targets; wait clears preview targets and defenders remain stationary. Opposing contact within one input step holds the attacker and is shown on the map. The scene shows projected positions and destinations; the destination picker uses the unscrolled grid. Positions survive serialization and intermission, and failed day persistence restores them. Missing/malformed rosters or positions retain the intent-only fallback.
- [ ] Deployment, step rate, contact radius, wait scope and stationary defender are provisional engineering choices. No strategic army coordinates, real squads, tactic eligibility, damage or combat results change. Original geometry, actual combat effects and both-side orders require Chinese-edition observations; no source evidence or canonical activation changed.

### Battle lifecycle regression repair (2026-12-02)

- CI run 46718819716 at 8cb1bf3 reported 945 passing and 3 failing tests. Reconcile older integration assertions with siege provision debit, single-human intermission and isolated field movement. Assert exact day-30 debit, real scene suspension, reload and automatic resumption without double charging; retain no-casualty assertions and verify preview movement after order close. Both scenes report a contextual day-30 failure without dropping the encounter. No combat formula or canonical activation changed.

### Contact projection and lifecycle restoration (2026-12-03)

- [x] CI 46922330164 (330a66f) found three previously fixed integration failures because the commit tree used an older base. Restore the six affected paths from the passing 3357e73 baseline while retaining the named pair projection. Check the candidate commit diff before changing main.
- [x] In the active field scene, START on an open day with valid provisional contacts opens a named pair list. C enters the existing five-slot normal-speed formation preview; fast speed does not permit selection. B returns through the windows. Reject stale contacts and invalid preview geometry. No formation application, save write, day advancement, duel, or damage is implied.
- [ ] Actual original contact transition, five formation geometries/order, squad combat and duel consequences still require direct Chinese-edition evidence. START, pair selection and slot numbering are engineering conventions, not verified original controls. No original evidence or canonical activation changes.


### Close squad independent command rehearsal (2026-12-03)

- HK manual pp. 32–33 and Japanese manual p.33 (https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf#page=33) document individual officer/squad commands, directional movement, approach toward the enemy commander, hold, and a timed retreat. Indexed manual text is available; direct page screenshot retrieval failed. In the normal-speed named contact preview, C after formation confirmation opens a transient command rehearsal using only the selected attacker's confirmed squad counts. Independently select and command the commander or each squad; START steps bounded rehearsal positions, B leaves without writing campaign data. The grid, initial placement, step rate and menu navigation are engineering conventions; selected formation geometry is not applied. No defender squad counts, casualties, timing, capture or retreat outcomes are inferred.
- [ ] Measure actual five formations, unit positions and clocks, command symbols and retreat eligibility/exit, both sides' squad allocations, combat and duel consequences before implementing original-game settlement. No canonical evidence or activation changed.


### Commander contact to duel-preparation barrier (2026-12-03)

- [x] Japanese manual p.35 (https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf#page=35) describes automatic entry into a duel when opposing officers contact during unit combat. The normal-speed rehearsal now retains the selected defender identity and stops local command execution on commander-to-commander overlap, showing a named duel-preparation notice. Ordinary squad overlap does not trigger it. Exact grid overlap, stationary defender and B return remain engineering conventions. The existing duel QA uses synthetic weapons; do not launch it as a campaign duel or assign fictitious weapons, health or results. No strategic state, battle day, or saves change. Direct target-edition capture of collision radius, inventory, duel entry and consequences remains required.



### Named duel weapon preparation (2026-12-03)

- [x] On a named commander-contact barrier, C opens a transient weapon review. A new optional officer `duelWeaponInventory` stores distinct explicit labels only; legacy absence is unknown, an empty array is known empty, and malformed arrays are rejected on save load. The existing canonical deployed-officer identity guards resolve both participants independently; no QA weapons or inferred inventory enter the campaign. Known attacker choices can be reviewed and confirmed without modifying equipment, day, resources or saves. Changed inventory invalidates the review. B returns to the frozen contact.
- [ ] Original inventories, weapon identity/strength/weight, defender choice, stamina, actual duel launch and consequences remain uncalibrated. No original evidence or default canonical activation changes. The optional field, label bounds and C/B flow are engineering conventions, not measured original controls.


### Named duel control mode preparation (2026-12-03)

- [x] Reuse the existing manual/automatic mode vocabulary and cycling rule in the field contact preparation after an explicit attacker weapon choice. The local state machine supports weapon → mode → confirmed preview, reversible B navigation and stale-inventory rejection at each stage. Unknown/empty own inventory blocks progression; confirmed mode cannot launch the QA simulator or change resources, time, equipment or saves. Explain distinct missing enemy inventory/selection and uncalibrated strength, weight, stamina and effects.
- [ ] Capture target-edition weapon list and strength/weight values, both officers' pre/post stamina, opponent selection, manual/auto outcomes, and return to the unit battle using the same repeatable starting save. Do not assign synthetic HP or apply an invented formula to the campaign. The local review and its controls remain engineering conventions, not a verified duel launch.


### Optional opposing commander movement (2026-12-03)

- [x] In the existing isolated normal-speed close squad rehearsal, A switches the known enemy commander between stationary hold (default) and deterministic approach toward the friendly commander. Both sides calculate steps from the same prior-position snapshot. Same-cell overlap or exchanged cells stops both sides at the existing named duel preparation barrier; an ordinary squad overlap does not trigger a duel. The mode and all positions remain transient, and no campaign save, clock, actual troop count, morale, damage or result changes.
- [ ] Enemy squad allocations, formation deployment and tactical AI decision rules still require direct target-edition observations. Approach, A toggle, one-cell steps and exchanged-cell detection are engineering choices, not original behavior claims. No original evidence or canonical activation changed.


### Explicit opposing squad rehearsal (2026-12-03)

- [x] Normal-speed confirmed close formation: A optionally opens a local defender composition editor for the selected named opponent, with the existing three types and 15-squad cap. C confirms an explicitly hypothetical roster; B discards it. Ordinary C still opens rehearsal with unknown defender composition, not zero defenders. Mirror provisional staging slots for explicit squads; enemy hold/approach applies to them and the commander using the same pre-step snapshot. Report named actor-ID contacts on overlap or exchanged cells; ordinary contact does not trigger a duel, freeze movement, apply damage or change troop totals. No actual defender allocation, save, clock, strategic result, original evidence or canonical activation changes.
- [ ] Original defender allocations, actual formations, squad targeting, collision behavior, attacks, morale, casualties and AI remain uncalibrated. The A editor, staging grid and shared approach behavior are engineering rehearsal controls, not original rules.

### Explicit close squad target pursuit (2026-12-03)

- [x] Add a transient named enemy-target picker to close squad rehearsal. The selected friendly actor can approach the explicitly selected enemy commander or configured enemy squad using its pre-step position. Unknown compositions do not produce targets; invalid or disappeared targets never fall back to a different opponent. Existing hold, directional and commander-approach commands remain intact; replacing a target order clears its identity. Existing same-cell/exchanged-cell contact detection reports the actual pair without casualties, while commander contact still freezes the rehearsal. No battle day, resources, saves or original evidence change.
- [ ] Original target selection, attack ranges, weapon/type differentiation, damage and AI remain uncalibrated. The extra command and picker are engineering rehearsal controls, not verified MD inputs.

### Pre-combat duel challenge branch (2026-12-03)

- [x] HK manual pp. 26–27 and Japanese manual pp. 27,35 describe a challenge before unit combat: either side may initiate; refusal leads to unit combat and acceptance leads to weapon selection for a duel. In the named contact preview, A opens an explicit two-role rehearsal of the challenge, with a reversible response. Refusal reuses normal/fast unit-combat preparation; acceptance reuses live named inventory review without generating an opponent decision or launching the duel simulator. Existing C unit-combat path and commander-contact path remain unchanged. Revalidate the current pair and speed before any step. No campaign writes, time, troop changes or combat outcomes.
- [ ] Direct target-edition challenge timing, prompts, AI response, fast-mode sequencing, weapon values, damage, and actual results remain uncalibrated. A, response defaults and explicit simulated opponent response are engineering UI choices. The manual text is indexed but the page image could not be retrieved. No original evidence or canonical activation changes.

### Directional manual duel defence (2026-12-03)

- [x] HK manual pp. 34–35 documents three attack/defence heights using B/C plus direction. The existing playable isolated duel QA now records high/middle/low guard from held C and D-pad, shows the selected guard and next rehearsal enemy attack height, and reduces QA damage only for matching heights. Release C to clear defence; auto mode retains a middle-height guard. Existing QA damage constants are reused, and the opponent cycles three heights solely for repeatable rehearsal. No campaign weapon, stamina, result, save or strategic effects are enabled.
- [ ] Verify target-edition defence timing, directional conflict handling, opponent tell/selection, hit resolution, actual strength/weight and damage. Simultaneous up/down resolving to middle, the enemy cycle, guard matching and the HUD cue are explicit QA choices, not calibrated original mechanics. Direct manual page image retrieval failed.


### Isolated duel QA frame integrity (2026-12-03)

- [x] Align manual A command opening with the auto-mode pause: preflight the manual input queue before movement, guard, cooldown, rage or hit updates. If A opens the window, discard earlier combat keys in that frame and keep later menu keys queued. End both manual and auto QA combat after a lethal player strike before enemy movement or retaliation. Regression cases cover held input, paused clocks, cancellation/resumption, terminal strikes and unchanged conflict state.
- [ ] Original simultaneous-hit ordering and command-window clock behavior remain unmeasured; the above is a QA consistency convention only. No new source evidence, combat parameters, strategic settlement or canonical activation changes.


### Isolated duel QA command outcomes and queue continuity (2026-12-04)

- [x] Preserve distinct local terminal reasons and messages for persuasion,
  surrender, retreat and ordinary HP depletion; retain the non-settlement
  notice on the result overlay. Failed persuasion and taunt remain nonterminal.
  Align automatic input preflight with manual mode so A pauses immediately even
  behind discarded combat keys, and retain subsequent menu input. Return once
  after the existing QA result delay. Cover terminal and nonterminal commands,
  lethal queued-input regression and immutable conflict state.
- [ ] Actual Chinese-edition success probabilities, rage behavior,
  surrender/capture/retreat consequences and return to named field combat remain
  uncalibrated. Result labels, QA win/loss mapping, input precedence and delay
  are engineering conventions. No campaign outcome or canonical activation changes.


### Opposing duel weapon review (engineering rehearsal)

- [x] After confirming the friendly weapon and manual/automatic mode, A optionally opens an explicit hypothetical opposing weapon picker using only the named opponent's recorded inventory. C retains the chosen label, B cancels editing, and returning to mode clears the hypothetical choice. Unknown/empty inventory blocks entry; any live review change invalidates the draft. Both C and START still cannot launch combat. The enemy AI choice rule remains unverified even after a hypothetical selection. No equipment, save, tactical clock, strategic state, source evidence or canonical activation changes.
- [ ] Observe the original opponent weapon selection, strength/weight and stamina values, battle timing, and outcomes in the Chinese edition. The optional A picker and its order are engineering conventions, not verified MD controls.

### Direct duel numerical observation audit

- [x] Add a target-edition observation schema, CLI and regressions to compare signed stamina deltas and repeated outcomes by recorded weapon data, control mode, guard, action and frame duration. Reject missing numeric fields, wrong-edition or unverified records and duplicate after frames; retain variable outcomes without inferring probabilities. See [DUEL_OBSERVATION_CAPTURE.md](DUEL_OBSERVATION_CAPTURE.md).
- [ ] Collect actual Chinese-edition captures and verify unrecorded spacing, timing, weapon selection, RNG and post-duel campaign effects. The auditor never enables formulas or changes campaign state; no source observations or default canonical activation changed.


### Close squad retreat boundary (engineering rehearsal)

- [x] JP manual printed p.33 describes delayed retreat, individual squad/officer movement off the screen and completion only when the commander leaves. The normal-speed close-contact rehearsal now exposes a gated retreat order. Actors travel to the lower preview edge and then leave the display; exited squads cannot receive orders or generate contacts. An ordinary squad exit does not end the unit engagement. Commander exit freezes the local rehearsal and B returns to contact preparation, without saving or settling battle effects. Domain and scene regressions cover both boundaries and immutable campaign state.
- [ ] Measure the original delay, exit side, movement speed, automatic return and combat interactions from target-edition captures. One preview step, lower-edge movement and B return are engineering conventions, not original timing or geometry. No original morale, casualties, army withdrawal or victory effects are applied. Source: https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf#page=33 (indexed text; scan inaccessible). HK manual pp.32–33 confirms individual commands. HK pp.36–37 additionally documents qualitative duel surrender, retreat and commander-defeat consequences; exact settlement requires a verified commander identity and outcome, with resource and prisoner rules still open.


### Qualitative duel outcome contract (engineering projection)

- [x] HK manual pp.36–37 and JP manual p.36 describe HP depletion as officer death and unit defeat, surrender as capture, and withdrawal as a return to retreating unit combat with reduced morale. Encode those qualitative effects in a read-only outcome projection; only an explicitly known army-commander role widens defeat or officer capture to the army. Never infer that role from a faction ruler, roster order or QA fixture. The QA result screen now distinguishes surrender and retreat from ordinary defeat and shows the unapplied rule. No actual death, capture, morale, army or city settlement is performed.
- [ ] Resolve the HK persuasion wording (joining the other side) versus JP wording (capture), verify the actual target-edition role and settlement, soldier disposition, exact morale delta and return transition. The QA scene still returns to its siege fixture, not to live named unit combat. Taunt prevents retreat temporarily and accelerates the opponent according to both manuals; exact duration and actual AI retreat decisions remain uncalibrated. No original evidence or canonical activation changes. Sources: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf#page=19 and https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf#page=36 (indexed text; page image unavailable).


### Duel taunt and opposing retreat boundary (engineering rehearsal)

- [x] Apply the already documented qualitative taunt rule (HK manual pp.36–37 / JP p.36): an opponent cannot withdraw while the taunt restriction is active. The isolated duel QA now has an explicit R-key opposing-withdrawal request in manual and automatic mode; it is rejected during the taunt lock, and can terminate the local duel after the lock expires. A command-menu opening still takes precedence and pauses the clock. Opposing withdrawal projects defender unit retreat and reduced morale, never army defeat or officer death. Failed persuasion's provisional rage does not itself establish a taunt restriction.
- [ ] Calibrate actual duration, enemy retreat decisions, original input and animation, and return to live unit battle with the original morale effect. The R key, reuse of 2600 ms QA duration, and local result display are engineering conventions. No campaign data, original observations, or canonical activation changed. Field army-commander identity remains unverified; do not substitute the first roster member or siege commander preview.


### Named duel withdrawal return (engineering rehearsal)

- [x] At a frozen named commander-contact rehearsal, A opens a reversible hypothetical friendly duel-withdrawal confirmation. C returns to the same local unit battle with the documented qualitative retreat and morale-decrease projection, without launching the duel QA or inventing a morale value. Existing participant positions and elapsed rehearsal steps are retained. Use the existing commander-exit boundary; no actual campaign outcome or write occurs.
- [x] Reject mismatched named pairs and duplicate withdrawal requests; preserve already exited actors and freeze order editing during the local continuation. Regression cases exercise cancellation, completion, and unchanged campaign state.
- [ ] Actual original duel result transfer, morale amount, opponent behavior, exact retreat formation/geometry and timing remain uncalibrated. For this hypothetical local exit only, all surviving friendly actors receive the existing retreat order, the enemy holds, new contact is suppressed and START advances a step. These controls and restrictions are engineering choices, not measured original behavior. Opposing withdrawal continuation, verified army commander identity, and strategic settlement are still blocked. No original evidence or canonical activation changes.


### Opposing named duel withdrawal continuation

- [x] Extend the frozen commander-contact withdrawal rehearsal to either named side. The existing A confirmation defaults to friendly withdrawal; left/right selects the opposing commander, C confirms and B cancels. A confirmed opposing withdrawal retains friendly positions, advances only the known enemy commander and explicitly configured enemy squads toward the existing lower-edge exit, and ends the rehearsal on commander exit. Unknown opposing squad composition remains unknown. No additional contact, order editing, morale amount, death, prisoner, army result or campaign save is applied. Tests cover both known and unknown compositions and the reversible scene flow.
- [ ] The side selector, both sides' exit geometry, stationary non-withdrawing side and explicit step controls are engineering conventions. Actual enemy retreat choice, original timing, morale and battle settlement, commander identity and authentic duel result handoff remain uncalibrated. No original evidence or canonical activation changed.


### Explicit field commander identity rehearsal (2026-12-04)

- [x] The field formation review may explicitly designate either side's hypothetical army commander from its own distinct named roster. Both default to unknown; A cycles the friendly choice and left/right cycles the opposing choice, including unknown. B discards the draft; C commits it with the existing formation transaction. Save/Continue preserves the draft and confirmed preview, and storage failure rolls back. The named contact view distinguishes explicitly designated army commander, other named unit commanders and unknown roles. Invalid/cross-side/duplicate names never establish a commander; the projection is explicitly unapplied and is not original identity evidence.
- [ ] Actual original commander designation, role assignment, death/capture propagation and field battle consequences remain blocked on direct target-edition observation. The optional selectors and role display are engineering conventions; no actual commander assignment, officer fate, morale, troop/resource, or victory settlement is enabled. Canonical activation and original evidence unchanged.

### Named field duel outcome review (2026-12-04)

- [x] At frozen named close commander contact, up/down opens a reversible read-only outcome review; left/right remains inert outside the review. Cycle hypothetical defeat, surrender (either side), withdrawal and the existing edition-dependent persuasion outcome. Resolve the affected officer and its explicit hypothetical field role against current tactical contacts. Only a selected army commander widens defeat/capture; unknown role does not. B returns without advancing the local clock; C/START do not settle anything. A withdrawal and C weapon preparation remain unchanged outside the review.
- [ ] The review controls, selected commander identities and opposing surrender scenario are engineering rehearsal conventions, not observed original gameplay. No actual duel is launched, no officer fate, morale, troop or resource data is written, and no canonical activation or evidence changes. Original target-edition settlement, identity selection and combat timing remain blocked on direct observation.

### Playable named duel QA round trip (2026-12-04)

- [x] Dedicated `?qa=field-battle-duel` opens a throwaway named commander contact. START enters the existing playable manual/automatic duel with synthetic weapons and stamina, using a detached conflict and no save interface. B at weapon selection restores the exact frozen contact. The actual simulator terminal reason returns once: either withdrawal resumes the existing local exit, while defeat/capture/persuasion remain a fixed read-only result. Non-QA contacts cannot launch the simulator; stale contacts discard it.
- [ ] This is an executable end-to-end QA integration, not verified target-edition combat. Synthetic names, controls, stamina, damage, enemy decisions and timing are engineering choices. No original evidence, live campaign settlement, or canonical activation changed. Direct Chinese-edition measurements remain necessary.


### Named duel terminal unit state in isolated QA (2026-12-05)

- [x] Acknowledge a simulated depletion or surrender result once in the local close battle, retain the named officer fate, mark only that commander unavailable, and freeze the encounter. Show the qualitative unit/army result using the existing explicitly hypothetical role; leave the remaining squads and all strategic state unchanged. B returns to preparation after the terminal panel. Persuasion remains read-only because edition wording differs. Repair the QA route catalog expectation and add an actual fixture-to-scene bootstrap regression.
- [ ] The terminal acknowledgement, visual removal, and freeze are QA conventions only. The original disposition of other squads, actual army identity, death/capture ledger, victory and settlement are still uncalibrated. No canonical activation or campaign writes.


### Isolated field QA result continuity (2026-12-05)

- [x] On leaving an acknowledged actual QA terminal panel, or a completed actual QA duel withdrawal, retain a transient named result in the field scene. Exclude the affected officer's unit from map markers and subsequent contact selection; an explicit hypothetical army-commander defeat/capture suppresses that entire side without inventing individual fates. Other eligible contacts remain selectable. Unfinished withdrawal, hypothetical review/withdrawal, persuasion and non-QA routes do not enter the ledger. Revalidate the pair, role and current runtime before recording. After a result, block raw strategic commands and save controls on the QA route; the map shows its local outcome. No campaign mutation, save schema, original evidence or canonical activation changes.
- [ ] This ledger is intentionally session-only and does not settle the real campaign. Excluding a whole unit/side after a QA result, the exit acknowledgement and the subsequent contact-only controls are engineering conventions. Actual original commander assignment, prisoner ownership, troop disposition, morale, victory and persistent transactional settlement remain uncalibrated.


### Isolated field QA battle completion and result inspection (2026-12-05)

- [x] Derive remaining named units from the validated tactical roster and actual session ledger. Distinguish exhausted sides (including explicitly projected army-commander outcomes) from a temporary lack of contacts with units remaining. A on the post-result map opens a scrollable result summary; B returns, and the raw strategic commands and save controls stay blocked. Invalid or stale tactical rosters produce no completion classification. No extra individual deaths/captures, victory transfer, casualty/resource formula, or strategic save is inferred.
- [ ] This is a QA completion classification, not original battle victory or persistent campaign settlement. A/B, the remaining-unit counts and the terminal summary are engineering UI choices. Actual surrender/retreat resource disposition, original victory criteria and commander assignment require Chinese-edition observations.


### Isolated field QA movement between engagements (2026-12-05)

- [x] The dedicated field-duel QA fixture now contains two opponents, with the second initially outside contact range. After an actual recorded result, START opens an eligible contact or, if both sides still have units but none are contacting, advances the nearest available attacker one orthogonal grid step toward an available opponent. Resolve ties in roster order. Use a detached scene-local position overlay for markers, contact admission and actual duel outcome handoff; retain the original runtime, day, army resources and save. Stop on contact or side exhaustion; reject a stale underlying roster/position snapshot. Regression tests cover a second actual simulated duel, final exhaustion, and stale overlay rejection.
- [ ] This is an executable multi-engagement QA continuation, not original field movement, AI, timing, victory, or persistent campaign settlement. The automatic nearest-pair choice and START control are engineering conventions. No canonical activation or original evidence changed.


### Opposing surrender and nested duel admission (2026-12-05)

- [x] Exercise the existing qualitative enemy-surrender contract through the executable isolated duel, not a hypothetical result picker. S explicitly requests opposing surrender in QA manual and auto modes; the first queued opposing request wins, but the player command window takes precedence. Return the actual reason through the existing named capture acknowledgement and session ledger, including the explicitly hypothetical army-commander capture projection. Reject requests outside active QA combat and invalidate nested sessions on a closed day, carryover or lost eligible contact. Tests cover both modes, command priority, terminal capture and unchanged campaign state.
- [ ] S, input precedence and the unconditional explicit QA request are test conventions, not an original enemy AI decision or verified MD control. No new surrender probability, prisoner transfer, troop disposition, strategic save or canonical activation. Original Chinese-edition outcome and settlement measurements remain required.


### Actual persuasion outcome in isolated field QA (2026-12-05)

- [x] A successful persuasion produced by the existing QA duel now reaches the same local terminal acknowledgement and result ledger as other actual results. Only the named opposing unit becomes unavailable for further QA contact; its fate remains explicitly edition-dependent, never death, capture or recruitment. Even a hypothetical army commander does not widen persuasion into army defeat. Other units remain eligible. Failed persuasion is nonterminal, and hypothetical result review cannot record it. Cover manual/auto, unchanged campaign and summary labels.
- [ ] The local exclusion is an engineering convention for continuing QA after a completed duel, not a verified original unit disposition. HK and JP manual wording differs on the ownership consequence. Original success probability, allegiance, troop transfer, resources, and strategic settlement remain blocked on Chinese-edition observations. No canonical activation or live save changes.


### Executable pre-battle challenge in isolated field QA (2026-12-05)

- [x] In the existing dedicated QA route, accepting either side's pre-combat challenge now launches the same detached manual/auto duel before formation selection, at normal or fast speed. Cancel weapon selection to return to the response; refusal preserves the existing formation branch. A real simulator terminal result is acknowledged into the existing session ledger only after live pair/role validation; actual withdrawal uses the already configured squad counts and completes a local exit before recording. Early cancellation or stale contacts record nothing. Production named-inventory review remains unchanged.
- [ ] QA-only acceptance, exit-before-first-step, explicit START steps and B acknowledgement are engineering controls, not measured MD behavior. Original challenge decisions, actual weapon/stamina data, retreat formation/timing and persistent campaign settlement remain blocked on Chinese-edition evidence. No source evidence or canonical activation changed.


### Persistent battle participant identity boundary (2026-12-05)

- [x] Share unambiguous army-ID and opposing-faction resolution between active conflict restore and battle exit. Reject duplicate selected IDs at field/siege entry, including duplicates from another faction. Reject stale, missing, wrongly affiliated or non-engaged participants at explicit non-settling field/siege exit; preserve the pending encounter, all army/city ledgers and the saved bytes. Existing valid exit and storage-failure rollback remain unchanged. Regression tests cover both battle types. This establishes an identity prerequisite for later atomic settlement, not an original-game cancellation or victory rule.
- [ ] Actual persistent death/capture, troop disposition, morale, allegiance and victory settlement still require calibrated Chinese-edition outcomes. No new outcome formula, QA activation, save schema or original evidence changed; legacy stale-conflict recovery on load remains unchanged.


### Shared battle day settlement boundary (2026-12-05)

- [x] Reuse the persistent participant identity resolver for both battle ration plans, with a single named-roster, duplicate-officer, status, troop snapshot and safe-balance check. Stage the day runtime separately from the campaign and publish it with the affected army ledger in one save; failure restores the original runtime and ledger references. Keep the existing preview-only no-debit path for incomplete legacy data. Reject an inherited siege target and an ambiguous headquarters owner; prevent command epoch overflow before advancing the day or debiting supplies. Add regression coverage for both battle types, rollback, duplicate identities and unsafe counters.
- [ ] This is a shared transaction for existing daily ration settlement, not a calibrated victory or officer-fate transaction. No new combat formulas, strategic capture, prisoner ownership, save schema, or canonical activation changed. Chinese-edition original timing and battle result evidence remain required.
