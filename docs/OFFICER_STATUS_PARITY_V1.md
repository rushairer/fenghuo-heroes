# Officer Status Parity v1

## Scope

This document defines the evidence boundary for the single-officer status screen in the
Chinese-ROM-targeted HD clean-room remaster.

## Confirmed interaction

The Japanese retail manual documents this drilldown:

1. Country status.
2. Press C to open that country's officer list.
3. Select an officer.
4. Press C to open the officer status screen.
5. B cancels/backtracks.

The runtime already follows this hierarchy. A is intentionally not treated as a second
confirm button on these screens.

## Confirmed status vocabulary

The Japanese retail manual establishes the field semantics. Chinese-release screenshots of 劉備 and 關羽 establish the displayed labels below (not a single linear reading order):

1. 水平
2. 官職
3. 文官級
4. 武官級
5. 體力
6. 武力
7. 知力
8. 德育
9. 忠誠度
10. 率兵力
11. 機動力
12. 兵力
13. 士氣
14. 攻擊力
15. 武器

`src/game/officer-roster.js` exposes this as `OFFICER_STATUS_FIELDS`, and the screen
renders the full set instead of the previous five-field placeholder.

## Values remain unverified for the Chinese ROM

The field names and semantics are documented, but the current Chinese-ROM character
table has not yet been transcribed field by field.

Therefore:

- known officer names/roles may be shown from the verified 189 opening rosters;
- all status values remain null / `—` until Chinese-ROM evidence is captured;
- values must not be borrowed from history books, Koei titles, fan databases, or the
  Japanese manual's example-character tables and silently presented as Chinese-ROM
  runtime facts.

## Portrait boundary

Seven 189 selectable-ruler HD portrait candidates already exist in the repository.
They remain `planned`.

Direct Chinese-release screenshots now establish the upper-left portrait slot and the light three-column status layout. The scene reserves that slot without enabling unreviewed portrait art; exact native-frame crop and HD portrait matching remain open. The visible second stamina and attack numeric slots and multiple weapon lines are reserved without inventing their values or semantics.

## Non-goals of this slice

This slice does not claim:

- per-city officer assignment is verified;
- officer status values are verified;
- exact native-frame portrait geometry is verified;
- current map geometry is original-game-accurate.

It only restores the evidence-backed field vocabulary and interaction structure.

## Direct Chinese-release screenshot references (2010-08-01)

- Article: https://fung2008.pixnet.net/blog/posts/3031736574
- 劉備 frame (`三國誌列博_002.JPG`): https://pimg.1px.tw/fung2008/48e8bf3fa604ec35ae90be5aea02f039.jpg
- 關羽 frame (`三國誌列博_003.JPG`): https://pimg.1px.tw/fung2008/dbf73972b31d017d3c3b8582f7598f98.jpg

These are direct displayed Chinese-language UI references, not opening-state captures. The level-18 characters are progressed campaign examples; their stats MUST NOT be used as 189 starting values. Frame geometry is projected approximately from the published 640px-wide images. The repository retains only URLs, independently implemented geometry and visible field labels, not the images.

### Runtime troop field exception

The city drilldown may now display 0 in 兵力 when a source-backed, consistent city ledger has zero aggregate soldiers and the officer is stationed there. This is a nonnegative-balance deduction, not a transcribed original officer value. Positive splits, deployed officers, scaffold placement and other status values remain unknown. Name-only and battle projections remain unchanged.

### Known deployed officer status in siege inspection

- [x] Production siege participant inspection reads an explicitly recorded personal morale value from the uniquely matched deployed officer's live source roster in a source-backed canonical campaign. Exact positive dispatch snapshots may also display personal troop counts only when the army total, conflict snapshot, complete residual city ledger and non-starvation guards still agree. The read-only projection survives legacy name-only conflicts by leaving unknown values blank; no aggregate morale or attack calculation is inferred. No new defender participants, tactical effects, source evidence or default canonical activation are introduced.
- [ ] Direct Chinese-edition morale/attack formulas, tactical casualties, defender participation and recruitment/training costs remain uncalibrated.

### Known deployed officer status in field inspection

- [x] Share the deployed-officer read model with siege and inspect both named field armies using their own persistent army IDs, origins and factions. Explicit personal morale and unchanged exact troop balances are shown only when the canonical provenance and identity/ledger guards pass. Legacy name-only conflicts, stale identities and unverified values stay unknown. A opens the existing strength window; C drills down to the recorded officer roster and individual status, B returns without saving or issuing orders. This drilldown is an engineering navigation convention, not measured original input.
- [ ] Original tactical selection geometry, morale/attack effects, individual casualties, training and recruitment costs still require direct Chinese-edition observations. No canonical activation, combat formula or source evidence changed.
