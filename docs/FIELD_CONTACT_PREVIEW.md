# Field contact projection and close formation preview

Named contact pairs are derived from validated provisional positions. START opens the pair list on an open battle day; C opens the five-slot normal-speed formation preview (fast speed blocks selection); B returns through the windows. Selection is transient and does not write saves, advance the day, change troops, apply formation, trigger a duel, or decide victory. Slot numbering and START are engineering conventions. Original contact geometry, formation order, and combat effects still require direct Chinese-edition evidence.

## Independent squad command rehearsal

After normal-speed formation confirmation, C opens the rehearsal when the selected attacking officer has a valid confirmed squad plan. Up/down selects an actor, left/right selects a command, C assigns it, START steps the local grid, B returns. One actor represents each planned squad plus the commander. Positions are neutral staging coordinates, not the selected original formation. The enemy commander marker is a stationary reference; no defender squad count is invented. Direction, approach and hold move only local actors; retreat timing and resolution remain blocked. No saves, resources, battle day or combat outcomes change.


## Commander contact and duel preparation

Japanese manual p.35 (https://segaretro.org/images/8/8a/Sangokushiretsuden_md_jp_manual.pdf#page=35) describes automatic entry into a duel when opposing officers contact during unit combat. The normal-speed rehearsal now retains the selected defender identity and stops local command execution on commander-to-commander overlap, showing a named duel-preparation notice. Ordinary squad overlap does not trigger it. Exact grid overlap, stationary defender and B return remain engineering conventions. The existing duel QA uses synthetic weapons; do not launch it as a campaign duel or assign fictitious weapons, health or results. No strategic state, battle day, or saves change. Direct target-edition capture of collision radius, inventory, duel entry and consequences remains required.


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


### Explicit target pursuit

The additional 指定敵隊 rehearsal command opens a target picker (UP/DOWN, C confirm, B cancel). Targets consist only of the named enemy commander and explicitly configured squads. Movement uses the chosen target's previous-step position, and changing orders clears the old target. An unavailable target holds rather than silently redirecting. This is not a verified original attack command or a damage formula; no strategic state changes.

### Pre-combat duel challenge branch (2026-12-03)

- [x] HK manual pp. 26–27 and Japanese manual pp. 27,35 describe a challenge before unit combat: either side may initiate; refusal leads to unit combat and acceptance leads to weapon selection for a duel. In the named contact preview, A opens an explicit two-role rehearsal of the challenge, with a reversible response. Refusal reuses normal/fast unit-combat preparation; acceptance reuses live named inventory review without generating an opponent decision or launching the duel simulator. Existing C unit-combat path and commander-contact path remain unchanged. Revalidate the current pair and speed before any step. No campaign writes, time, troop changes or combat outcomes.
- [ ] Direct target-edition challenge timing, prompts, AI response, fast-mode sequencing, weapon values, damage, and actual results remain uncalibrated. A, response defaults and explicit simulated opponent response are engineering UI choices. The manual text is indexed but the page image could not be retrieved. No original evidence or canonical activation changes.
