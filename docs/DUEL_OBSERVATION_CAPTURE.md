# Direct Chinese-edition duel observation protocol

This is a capture and transcription audit, not a calibrated duel simulator. Use the unmodified Hong Kong Chinese edition and identify the ROM build locally (e.g. SHA-256); do not commit ROMs or extracted assets. See the existing DUEL_PARITY and PARITY_ROADMAP documents for the manual-backed interaction structure and remaining uncertainty.

## Capture sequence

- Restore the same starting save before each repeat. Record both named officers, their selected weapons, the observed weapon strength and weight, pre/post stamina and exact native frame references. A value that cannot be observed must remain unknown; do not substitute QA values or zero. Incomplete samples are not accepted by the numerical auditor.
- Compare each manual attack height against no guard and each guard height, holding starting geometry and all other inputs constant. Record spacing, input timing, hit/miss and animation notes in the original source notes; compare only like-for-like experiments. Capture weapon-dependent movement in separate notes/frames, rather than infer it from damage.
- Capture persuasion, taunt, surrender and retreat independently, noting whether the duel continues and what happens after returning to the field battle. Repeat identical starting conditions and retain variable outcomes. Capture automatic mode intervals separately. Keep the entire original recording for review; this schema does not encode all side effects or establish causal isolation on its own.
- Capture the challenger and commander-contact entry separately. Record the chosen opponent weapon and observed selection controls, rather than assuming the hypothetical enemy picker is original behavior.

## Format and audit

Start with the empty bundle `{"version":1,"sources":[],"observations":[]}`. Add sources with `id, ref, buildId, edition: "zh-hk", kind: "local-video" | "local-screenshots"`. Each observation has:

- `id, sourceId, verified, isolated, beforeFrame, afterFrame`: stable references, verified against the recording; distinct before/after frames; each after frame is counted once per source reference.
- `context`: `saveRef, mode: manual | auto, entry: challenge | commander-contact`.
- `action`: high-attack, middle-attack, low-attack, persuade, taunt, surrender, retreat, or auto-interval (auto only).
- `actor`: attacker or defender; `opponentGuard`: none, high, middle, low; `elapsedFrames`: positive native-frame count.
- `participants.attacker` and `participants.defender`: each has `name, weapon, strength, weight`. Strength/weight here refer to directly observed weapon data; the schema does not prescribe their original ranges.
- `before.attacker.stamina`, `before.defender.stamina`, and matching `after` fields: observed nonnegative safe integers.
- `outcome`: ongoing, attacker-defeated, defender-defeated, persuaded, surrender, retreat, or other (document details in source notes).

Run `node scripts/audit-duel-observations.mjs /path/to/capture.json`. Exit 1 means rejected records/source metadata; exit 2 means input or parse failure. The report distinguishes single, repeated and variable outcomes and gives signed stamina changes. Variability is not a transcription failure by itself, nor evidence of a probability formula. Grouping uses build, save, control/entry, action, actor, guard, duration, weapon data and starting stamina. Unrecorded geometry, timing, opponent behavior and RNG still require human review; the tool does not authenticate the frames. It always reports formulaReady false. No combat rules, saves, or production activation are changed.

## Still required

Obtain direct target-edition captures and independently review the evidence, especially exact movement/spacing, both weapon choices, stat interpretation, damage and post-duel consequences. The empty bundle contains no observations; synthetic tests are not source data.
