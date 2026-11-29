# Parity Evidence Catalog

This catalog defines what each source is allowed to prove. It exists to prevent a
plausible recollection, guide or historical map from silently becoming canonical game
data.

## Confidence tiers

### Tier A — direct target evidence

Use directly for parity when the edition is applicable and the referenced page/frame
is recorded.

- Official manual scan.
- Direct Chinese-ROM screenshot.
- Direct Chinese-ROM video frame / reproducible emulator capture supplied lawfully.

Tier A may establish exact visible copy, layout, coordinates, input behavior or values
when the source actually shows them.

### Tier B — repeatable observed play

Long-form play recordings and detailed play logs from the correct Mega Drive title.

Use for:

- observable state transitions;
- order of prompts;
- movement behavior;
- timing leads;
- scenario/ownership leads that can later be frame-verified.

Do not promote a Tier B statement to an exact coordinate/value when the frame/value is
not directly captured.

### Tier C — community recollection / guide

Use only as a research lead unless independently corroborated.

Never use historical geography or another Three Kingdoms game as a substitute for
Chinese-ROM map evidence.

## Current sources

### JP Mega Drive manual — Tier A

Source:

- https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf

Can establish:

- screen/input semantics documented by the manual;
- odd/even month flow;
- march command sequence and documented provision formula;
- full-map function and screen anatomy;
- battle command families documented in the manual.

Cannot establish by itself:

- exact Traditional Chinese strings;
- Chinese-ROM edition-specific ruler counts or spelling variants;
- Chinese-ROM city coordinates unless a page directly depicts the target layout and
  the edition difference is resolved.

### HK / Traditional Chinese manual scan — Tier A when legible

Source currently referenced by the project:

- https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf

Priority use:

- exact Traditional Chinese command terminology;
- exact Chinese-edition screen copy;
- edition-specific differences from the Japanese manual.

Every adopted string/value still needs a page reference.

### Chinese-ROM EC / RAM table — Tier C layout lead

Source:

- https://www.ng173.com/thread-152866-1-1.html

The published Traditional-Chinese Mega Drive memory-code table identifies:

- a 40-entry city sequence matching the project's `ZH_ROM_RAM_CITY_ORDER`;
- money table base `0xE000`, 4-byte city stride;
- food table base `0xE0A0`, 4-byte city stride;
- troop table base `0xE500`, 4-byte city stride;
- ruler selector address `0xF67A` with explicit selector values.

Allowed use:

- memory-layout and capture-address planning;
- corroborating the RAM city identity sequence;
- identifying which runtime memory cell to observe in a lawful local session.

Not allowed:

- treating cheat "maximum" values as original starting values;
- deriving map coordinates or route topology from address order;
- treating RAM address order as visible country-number order;
- deriving scenario ownership merely from selector IDs.

Runtime contract: `src/game/zh-rom-ram-evidence.js`.

### 埼玉帝国 play log, part 1 — Tier B

Source:

- https://saitamat.blog.fc2.com/blog-entry-378.html

Observed leads:

- the field map is free-map rather than point-to-point;
- the world is described as a fine square grid and armies move through it cell by
  cell;
- START exposes the full map;
- officers are observed as acting once per month;
- one inspection category (domestic/diplomacy/military) is selected for the turn;
- transport uses the three fixed cargo choices already protected elsewhere.

These observations are valuable for behavior calibration, but exact grid size, movement
days and formulas still require direct frame/timing capture.

### 埼玉帝国 play log, part 2 — Tier B

Source:

- https://saitamat.blog.fc2.com/blog-entry-379.html

Observed leads:

- march flow includes a dedicated route prompt before route editing;
- battle presentation includes field map, battle map, unit combat and duel surfaces;
- ruler death can continue through successor selection.

Do not infer the complete succession rule or battle formulas from the prose alone.

### Chinese-ROM long-form playthrough — Tier B

Source:

- https://www.bilibili.com/video/BV1i4421F7cq/

Priority capture tasks:

- 189 opening full-map frames;
- city labels and ownership colors;
- full-map and field-map correspondence;
- route cursor/grid measurements;
- march timing per grid step;
- siege and duel frame timing.

The repository must store only frame references/measurements, not copied video assets.

### PTT original-game play record — Tier C / corroborating observation

Source:

- https://www.ptt.cc/bbs/Old-Games/M.1299229026.A.78D.html

Current protected fact:

- Liu Bei 189 opening is associated with 代縣.

This remains sparse corroborating evidence and must not be expanded into a complete
ownership map by historical inference.

### Chinese monthly command prompt — corroborated Tier C copy, direct frame pending

Independent Chinese-language recollections of the Chinese release preserve the same
monthly prompt wording:

- https://zazu.tw/talks/6419
- https://black16bit.pixnet.net/blog/posts/5036126701
- https://acg.gamer.com.tw/acgDetail.php?s=48215

Protected copy:

- 「（君主名），本月想搞什麼？」

The runtime already used this exact Traditional Chinese wording before it was moved
into a protected copy contract. Multiple independent recollections now justify keeping
that copy stable against casual modernization or Simplified-Chinese rewrites.

Confidence remains below Tier A: a direct Chinese-ROM frame or legible Traditional
Chinese manual page is still required before marking the copy frame-complete.

### Fiscal calendar timing — community leads only (Tier C)

Independent player recollections of this precise Sega MD title describe gold
receipts around month 4 and rice receipts around month 10:

- https://www.ptt.cc/bbs/Old-Games/M.1298730665.A.ED3.html
- https://gmerago.com/forum.php?mod=viewthread&tid=4372

These are leads about event timing, not verified formula or amount evidence.
One historical discussion initially recalled different months before
another participant corrected it, so only direct Chinese-ROM transition
frames may promote a timing conclusion. Required controlled capture:

1. Record city gold, rice, development, governance and tax rates before
   ending March, then record the first April state.
2. Repeat for September to October; separate individual city effects from
   unrelated combat, trade and governance changes.
3. Compare at least two independently reproduced transitions and record
   scenario, difficulty and exact before/after source frames.
4. Do not infer a linear tax rate formula or insert placeholder income.

## Immediate acquisition order

1. Chinese-ROM 189 full-map screenshot(s): 40 city coordinates + visible ownership.
2. Chinese-ROM field-map screenshots at known cursor locations: logical grid scale.
3. Village-complete sweep: every village marker and coverage proof.
4. Route/movement capture: one-cell movement timing and monthly movement boundary.
5. 189 city status sweep: starting gold / food / troops / development / rule /
   defense / training where visible.
6. Officer status / city assignment sweep.
7. 200 and 215 opening ownership/state captures.
8. Siege/field-battle/duel frame timing and numeric consequence calibration.

## Promotion rule

A fact moves into production canonical data only when its evidence record includes:

- source ID;
- source tier;
- edition;
- page/frame reference;
- observed value/coordinate;
- verification state.

A source URL by itself is not a canonical data record.

### Domestic-economy range and threshold leads — Tier C only

A Chinese-version player's detailed account reports development/production
(`產值`) up to 999 and governance (`統治力`) up to 200, with a
governance risk at tax rates above 45:

- https://www.mobile01.com/topicdetail.php?f=37&t=3156936

A separate player conversation independently discusses a 45% tax threshold
and April gold / October food timing, but contains anecdotal experience
rather than a controlled before/after capture:

- https://www.ptt.cc/bbs/Old-Games/M.1298730665.A.ED3.html

These observations are recorded solely to guide capture priorities.
They do NOT authorize production formula constants, stat caps, monthly
income, rebellion probability or development/loyalty changes. A
Chinese-ROM frame/RAM sweep must confirm exact limits, timing and
effect formulas under recorded scenario and difficulty conditions.

### Chinese-language screenshot references — direct UI evidence, scenario unknown

The 2010-08-01 article https://fung2008.pixnet.net/blog/posts/3031736574 contains original-game Chinese-language screens. Directly inspected frames:

- `三國誌列博_002.JPG` and `_003.JPG`: officer status (see `OFFICER_STATUS_PARITY_V1.md`). Valid for visible labels and panel anatomy; progressed campaign statistics are not opening data.
- `_004.JPG`: https://pimg.1px.tw/fung2008/0d86819ed9f925aa58cf1d43c5cf03ef.jpg — march menu showing 移動 / 分散 and army summary. A single frame does not prove every command availability or exit rule.
- `_012.JPG`: https://pimg.1px.tw/fung2008/d40a651053f29605272885e593605b78.jpg — final 統一度 display. Does not establish score formula or all victory conditions.

The article's prose is a community lead, not evidence of exact combat, alliance or action eligibility formulas. No screenshot assets are copied into the repository.

For the existing Chinese longplay BV1i4421F7cq, the published chapter list provides focused capture leads: P1 (189, 12:35) opening/economy; P4 (192, 25:34) defense battle; P18 (199 first half, 34:57) transport; P19 (199 second half, 35:30) succession. These are chapter descriptions, not verified gameplay frames or exact timing measurements.

### HK manual indexed text: battle follow-up

The indexed HK manual text for printed pp. 30–36 is available even
though direct page-image retrieval returned HTTP 403. It independently
corroborates destination continuity across days (pp. 30–31) and player
commands during automatic duels (pp. 34–36). The close unit-combat
formation selector has five choices and is available at normal battle
speed (pp. 32–33); this is distinct from the earlier squad-count
preparation UI. Exact formation geometry, weapon and officer values,
and Chinese screen layouts still require legible page images or ROM
captures. Do not use OCR associations as verified numerical records.

### Battle-map reference frames (observed visual evidence only)

- Chinese-language frame `三國誌列博_022.JPG`: https://pimg.1px.tw/fung2008/2509aea34f05dafbc9fd0501546f7b7b.jpg (article 2010-08-01). The displayed 640px-wide image contains a top-down terrain view, a walled enclosure, multiple compact red/blue flag markers with a light numeric strip, and a compact dark day label at upper right. One unobstructed marker is approximately 32px wide and 32–36px high, or about 16×16–18 logical pixels assuming the 2× horizontal scale. Vertical padding/crop and exact text metrics are not calibrated. Scenario, battle subtype, camera origin, number meaning, unit identity and deployment rules are unknown.
- Japanese-language corroborating frame: https://p7.itc.cn/images01/20230926/cf58e6846cf546f1a87a5f91c67acff4.jpeg (article https://www.sohu.com/a/723579171_492137, 2023-09-26). Shows the same compact flag/number presentation and upper-right day plaque, with a bottom contact message. Japanese text does not establish Chinese copy or timing.

These are externally hosted reference frames, not production assets or canonical geometry records. No image bytes are copied. The second frame is not a successive frame of the first; no speed, route, contact radius or combat formula can be inferred by comparing them.

### Officer return and transport interception follow-up (Tier B/C)
- Chinese recorded-play description (2019-04-10): https://www.youtube.com/watch?v=K2J3b1WObyI describes Liu Bei looping back into the departure city without troops in a special suspended-siege setup. No frame inspected; normal return, cargo and experience rules remain open.
- Japanese play log https://saitamat.blog.fc2.com/blog-entry-378.html describes carried gold/rice becoming the resources of newly occupied empty cities. Chinese chapter 15 of https://www.bilibili.com/video/BV1i4421F7cq/ is an empty-city occupation capture lead, not numeric evidence.
- https://www.ptt.cc/man/Emulator/DC9F/D25D/D904/D93A/D603/D141/D811/DAF7/M.1114325543.A.D1E.html (2005 discussion) contains conflicting reports about transport overlap vs adjacency. Do not extend the current overlap projection to adjacent interceptions without direct measurements.

### March funds input evidence
- HK manual pp.24–25 indexed text and figure description: departure funds and provisions are specified before route confirmation; army menu displays funds, provisions and officer count. Japanese play log https://saitamat.blog.fc2.com/blog-entry-378.html (2023-05-27) reports fine-grained departure amounts rather than transport's fixed cargo. No exact numeric input limits or digit controls are verified.

### Small sortie lead (Tier C)
- https://www.sohu.com/a/338382887_120303910 (2019-09-03) describes a named ten-soldier sortie in a special training setup. The Baidu answer https://zhidao.baidu.com/question/589166069091354725.html reproduces the same account and is not independent. This supports relaxing the engineering minimum for known officers, not exact original capacity, steps, garrison or battle effects. HK manual pp.30–31 indexed figure text shows a 171-soldier tactical count; original departure controls remain unmeasured.

### Provision duration lead (Tier C)
- https://zhidao.baidu.com/question/589166069091354725.html reports a 999-day provision choice in a special training setup; the same account is reproduced at https://www.sohu.com/a/338382887_120303910. Not independent corroboration, nor proof of a maximum or exact input controls. HK manual pp.24–25 confirms choosing grain and the daily ration formula; scan retrieval returned HTTP 403.

### Recurring development/welfare
HK manual pp.20–21 indexed text explicitly describes monthly continuation using an assigned officer and budget: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf (page image retrieval returned HTTP 403). Japanese MD play log https://saitamat.blog.fc2.com/blog-entry-378.html corroborates automatic recurrence and reports officer exclusivity. Chinese player discussion https://www.ptt.cc/bbs/Old-Games/M.1298730665.A.ED3.html corroborates ongoing assignments. Exact settlement, release, exclusivity and effect rules remain unverified; only stored configuration is enabled.

### Recurring defense (HK manual pp.22–23)
The indexed HK manual explicitly states that defense may continue monthly in the same manner as development and welfare: https://segaretro.org/images/c/c3/Sangokushiretsuden_md_HK_manual.pdf.pdf . Direct scan retrieval returned HTTP 403. This confirms recurrence, not the exact actor/budget controls or numerical effect. The shared draft is an engineering projection and remains configured-unapplied.

### Annual tax settlement and governance lead
The HK manual pp.20–21 indexed text and JP retail manual establish April gold
and October rice seasonality (see TAX_RATE_PARITY_V1.md). The 2011 Chinese
community report https://www.ptt.cc/bbs/Old-Games/M.1298730665.A.ED3.html
suggests testing rates around 45 for governance penalties. It does not prove
exact amounts, timing within the month, or general thresholds. Runtime marks
seasonal milestones as blocked, never as applied income.


### Officer garrison — community observation

Chinese-edition PTT play report (2011-03-02): https://www.ptt.cc/bbs/Old-Games/M.1299062635.A.D94.html describes a restriction requiring one officer to remain guarding a city. This is a community workflow observation, not a verified original frame or a rule for governor/ruler eligibility. The runtime applies a city-local named-officer guard when placement is verified; the scaffold only prevents exhausting its known faction roster. No troop minimum, governor rule or capture effect is inferred.

### Recurring configuration exclusivity

The 2023-05-27 Japanese MD play log
https://saitamat.blog.fc2.com/blog-entry-378.html explicitly describes one
officer each for development and welfare and ongoing duties excluding other
actions. This is cross-edition observed behavior, not direct Chinese-edition
proof of every command restriction. The runtime prevents duplicate recurring
configuration slots (including defense as a provisional integrity constraint);
actual action locks and execution remain unverified.


### Empty-city occupation — corroborated workflow
The Japanese play log (2023-05-27, https://saitamat.blog.fc2.com/blog-entry-378.html) reports dispatching officers to occupy vacant cities and using their carried money and rice as city resources. A Chinese player account https://kknews.cc/zh-tw/game/bkx9y3j.html independently describes occupation of unowned cities as part of unification; Chinese longplay BV1i4421F7cq part 15 provides a focused capture lead. Neither Chinese source establishes exact cargo amounts or arrival coordinates. Enable only a narrow zero-ledger canonical case, using remaining carried balances for conservation, not an inferred formula. No direct target frame has been measured.

### Home cargo return research boundary

The Chinese guide https://www.sohu.com/a/338382887_120303910 describes a special officer-only return loop; https://www.ptt.cc/bbs/Old-Games/M.1298730665.A.ED3.html describes returning to a city with a captured ruler and sufficient provisions. The Japanese play log https://saitamat.blog.fc2.com/blog-entry-378.html describes carried resources becoming newly occupied city resources. None establishes the exact normal home-return cargo formula. The narrow canonical officer-only cargo return conserves remaining ledger balances as an explicitly provisional engineering rule, without inferring new income, health or experience. Verify against before/after Chinese-edition captures before claiming parity.

### Transport lifecycle boundary
HK manual pp.20–21 indexed text confirms three fixed own-territory loads; pp.24–25 confirms raiding transport units. Japanese play log https://saitamat.blog.fc2.com/blog-entry-378.html corroborates cargo amounts; Chinese guide https://www.sohu.com/a/338382887_120303910 reports overlap raiding. These do not establish path, travel rate, precise collision timing or loot recipient. The narrow canonical transport ledger uses explicit provisional movement solely for uncontested cargo conservation; no new original movement/capture rule is claimed.

### Transport contact follow-up

The Chinese guide https://www.sohu.com/a/338382887_120303910 reports receiving resources when a dispatched officer overlaps a foreign transport; https://zhidao.baidu.com/question/589166069091354725.html repeats the account and is not independent confirmation. It does not identify the exact recipient ledger, simultaneous timing or alliance behavior. Runtime now permits spatially disjoint convoy movement using actual march sweeps, conservatively holds potential crossings, and does not award loot. No new original-game numeric rule is claimed.

### Cross-edition stationary transport raid corroboration

The Japanese MD trick list https://uw.netlify.app/details/md/173 describes an own marching army overlapping a foreign transport and taking gold and provisions. The Chinese guide https://www.sohu.com/a/338382887_120303910 describes the same action. These are community reports, not direct measured frames; neither establishes exact ledger destination, amounts, alliance exceptions or timing. The canonical-only stationary exact-overlap case transfers intact cargo to the unique waiting army as a conservative engineering ledger projection; uncertain sweeps continue to hold cargo. Do not claim original interception parity.
