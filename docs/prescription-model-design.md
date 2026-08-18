# Prescription Model — Design Proposal (Draft)

**Status:** Draft for design-review gate · 2026-07-22
**Depends on:** [`prescription-model-evidence.md`](./prescription-model-evidence.md) (source grammar), [`program-building-live-schema-verification.md`](./program-building-live-schema-verification.md) (destination reality), [`truecoach-json-contract-templates.md`](./truecoach-json-contract-templates.md) (import bundle)
**Not yet:** validated against 2–3 full Tim programs (the open Phase 0 gate item), nor approved.

> This proposes *how Durability represents a prescription*. It is the single biggest design decision in Program Building: the richness of this model decides whether imports parse cleanly or degrade into text blobs, and whether the coach builder, the importer, iOS delivery, and athlete logging can share one contract.

---

## Governing test

> Can Durability preserve the instruction's practical meaning, let a coach edit it naturally, render it clearly to an athlete, and retain the original source text when structured interpretation is incomplete?

A model passes only if it survives a **round trip**: source text → structured form → rendered/edited → back to faithful text, with the raw original never lost.

---

## 1. Grounded current-state reality

Verified against the live DB, the iOS app, and the dashboard — not the docs.

**In the database.** `movement_block_items` has typed columns `sets, reps, duration_seconds, rest_seconds, weight_kg` plus a `default_dose jsonb`. But of 3,982 live rows:
- `default_dose` is populated on **all 3,982**; the typed `reps` column on **23**, `duration_seconds` on **37**, `weight_kg` on **0**.
- So the typed columns are vestigial; the real prescription already lives in the JSON blob.
- Worse, `default_dose` carries **two incompatible schemas** at once: an actual prescription `{"reps":10,"sets":3,"rest_seconds":60}` on some rows, and a semantic *classification* `{"type":"strength","focus":"legs","progression":"foundation"}` on others. One column, two meanings, no validation.

**In the iOS app.** `MovementBlockItem.defaultDose` is typed `[String: Any]` (untyped). The app reads exactly three keys — `sets`, `reps`, `duration_seconds` — through three duplicated copies of the same `"3 sets × 10 reps × 45s"` formatter. `weight_kg`, `rest_seconds`, `distance`, and `rpe` are never shown to the athlete. A **separate, stranded, strongly-typed `Intensity` struct** (`reps/sets/weightKg/distanceMeters/durationSeconds/rpe`) exists in the legacy "Plan" system and is not connected to the block-items path.

**In the dashboard.** The program/block builder is a convincing UI backed entirely by mock data and in-memory state (`savedWorkouts` resets on reload); no program table is persisted. Its mock prescription is also just `sets/reps/duration/rest`.

**Conclusion.** Durability already has *two* half-built prescription models that don't talk to each other, and the one in production is a schema-less blob doing two jobs. The design mandate ("extend, don't fork") therefore means **consolidate to one explicit, validated model** — and a raw-text fallback isn't a hack, it's formalizing how data is *already* stored.

**What the source demands.** TrueCoach's canonical prescription is the free-text `WorkoutItem.info` (e.g. `"3 x 8 | RPE 7 | 60s rest"`, or a multiline `"5 Pushups\n10 Pullups\n10 XYZ"`), with grouping encoded by a forward `linked` flag and ordering by `position`. Tim's real forms (from the evidence set) include nested timed efforts, per-side and alternating work, load ranges, qualitative load, tempo cues, and intra-repetition rest. No typed-column schema can hold that without loss.

---

## 2. Design principles

1. **Raw-first hybrid.** Every prescription keeps its original text (`raw_prescription`). Structure is an *optional overlay* added only when parsing confidence is sufficient. Nothing is ever discarded to fit a column.
2. **Explicit target.** What you're counting — reps, time, distance, or custom — is a **named kind**, never inferred from which column happens to be non-null (the mistake the current schema makes).
3. **Composable load.** Load is a typed value object (weight / %1RM / RPE / RIR / range / qualitative / bodyweight / free-text), not a single `weight_kg` column.
4. **Explicit grouping.** Supersets and circuits are **first-class groups**, not implied by row order or a lone boolean. Import reconstructs them from TrueCoach's `linked` chains; the builder edits them directly.
5. **Prescribed ≠ performed.** The prescription (what the coach wrote) is separate from the athlete's logged sets (what they did). This design covers only the prescription; set-level logging is a sibling model (noted in §8).
6. **Extend, don't fork.** Attach to the existing `programs → weeks → workouts → blocks → movement_block_items` hierarchy. Consolidate `default_dose` and the legacy `Intensity` struct into this one model.
7. **Versioned & validated.** The structured payload has a declared `schema_version` and is validated at write time (RPC / app), unlike today's free-for-all `default_dose`.

---

## 3. Conceptual model

A **prescription** hangs off one **prescribed occurrence** (a `movement_block_item` — the analog of a TrueCoach `WorkoutItem`) and has:

- a **target** — kind (`reps` | `duration` | `distance` | `custom`) + value, with optional **nested effort** (e.g. "2×15s within each set");
- a **set structure** — a uniform spec, or a per-set list (set 1: 10 reps, set 2: 8 @ heavier);
- a **side scope** — `bilateral` | `per_side` | `alternating` (sequencing kept distinct from a mere boolean);
- a **load** — the composable value object above;
- a **tempo** — structured phases (`eccentric`/`pause`/`concentric`/`pause`) or a raw cue;
- a **rest** — with an explicit **scope** (`between_reps` | `between_sets` | `between_exercises` | `between_rounds` | `between_groups`);
- **cues** and **equipment/setup** — free text;
- and always the **raw_prescription** + optional **source_snapshot** (import provenance).

Occurrences combine into **groups** (`standalone` | `superset` | `circuit` | `giant_set`) within a block, and groups carry group-level attributes (rounds, inter-round rest) when known.

---

## 4. Structured payload schema (`prescription` JSONB, v1)

Defined, validated, versioned — the opposite of today's `default_dose`. Fields are optional; absence means "unspecified," and `raw_prescription` is authoritative when structure is incomplete.

```jsonc
{
  "schema_version": 1,

  "target": {
    "kind": "reps",                    // reps | duration | distance | custom
    "value": 8,                        // number when a single target
    "min": null, "max": null,          // for rep/time/distance ranges (e.g. 8-12)
    "unit": null,                      // "s" | "y" | "m" | "in" ... (kind-dependent)
    "nested": null                     // e.g. { "count": 2, "kind": "duration", "value": 15, "unit": "s" }
  },

  "sets": {
    "count": 3,                        // uniform set count
    "per_set": null                    // OR array of overrides, one per set (see §7)
  },

  "side": { "scope": "bilateral" },    // bilateral | per_side | alternating

  "load": {
    "kind": "weight",                  // weight | percent_1rm | rpe | rir | qualitative | bodyweight | free_text
    "value": null, "min": 25, "max": 35,
    "unit": "lb",                      // lb | kg | % (for percent_1rm)
    "qualifier": "start at",           // e.g. "start at", "moderate to heavy"
    "text": null                       // preserves qualitative/free-text load verbatim
  },

  "tempo": {                           // structured when parseable...
    "eccentric_s": 3, "pause_bottom_s": null, "concentric_s": null, "pause_top_s": 3,
    "raw": "3s hold at top / 3s down"  // ...raw cue always retained
  },

  "rest": { "scope": "between_sets", "seconds": 60 },

  "cues": "Feel this in core & shoulders",
  "equipment_setup": "Red or blue band | Pad | 18\" box"
}
```

Companion fields promoted to real columns on `movement_block_items` (for querying, rendering defaults, and cheap filters):

| Column | Type | Why promoted |
|---|---|---|
| `raw_prescription` | `text` | The always-present fallback; authoritative when structure is partial. |
| `target_kind` | `text` (enum-checked) | Drives renderer + filters without opening the JSON. |
| `prescription` | `jsonb` | The structured overlay above (validated, versioned). |
| `source_snapshot` | `jsonb` | Original imported object for provenance/round-trip (null for hand-built). |
| `sets` | `int` (keep) | Common enough to promote; mirrors `prescription.sets.count`. |

Grouping (supersets/circuits) — a lightweight first-class construct within a block:

```
movement_block_item_groups
  id, movement_block_id, position (order within block),
  group_kind text CHECK (standalone|superset|circuit|giant_set),
  rounds int null, rest_between_rounds_seconds int null, label text null
```
and `movement_block_items.group_id → movement_block_item_groups(id)` + `position_in_group int`. A `standalone` group holds exactly one item. This maps directly from TrueCoach's `linked`-chain reconstruction: sort by `position`, open a group while `linked=true`, close it on the first `linked=false`.

---

## 5. Round-trip validation against the evidence set

Every prescription form in `prescription-model-evidence.md`, mapped to `raw_prescription` + structured overlay. (Raw is always retained; only the overlay is shown.)

| Source text | Structured overlay (abbreviated) |
|---|---|
| `3x10` | `target{kind:reps,value:10}`, `sets{count:3}` |
| `3x45s` | `target{kind:duration,value:45,unit:s}`, `sets{count:3}` |
| `3x (2x15s)` | `sets{count:3}`, `target{kind:duration, nested:{count:2,kind:duration,value:15,unit:s}}` |
| `3x40y` | `target{kind:distance,value:40,unit:y}`, `sets{count:3}` |
| `3x8 \| Reps/side` | `target{kind:reps,value:8}`, `sets{count:3}`, `side{scope:per_side}` |
| `3x (2x15s) \| Alternate sides` | nested as above + `side{scope:alternating}` |
| `Start at 25-35 lb` | `load{kind:weight,min:25,max:35,unit:lb,qualifier:"start at"}` |
| `2 DB (moderate to heavy)` | `load{kind:qualitative,text:"2 DB (moderate to heavy)"}` |
| `Red or blue band \| Pad` | `equipment_setup:"Red or blue band \| Pad"` |
| `Start at 18" Box` | `equipment_setup:"Start at 18\" box"` |
| `Lower for 3s` | `tempo{eccentric_s:3, raw:"Lower for 3s"}` |
| `3s hold at top/3s down` | `tempo{pause_top_s:3, eccentric_s:3, raw:"..."}` |
| `Rest 5s between reps` | `rest{scope:between_reps, seconds:5}` |
| `Feel this in core & shoulders` | `cues:"Feel this in core & shoulders"` |
| linked `true→false` pair | two items in one `group_kind:superset` group |
| `5 Pushups\n10 Pullups\n10 XYZ` with `is_circuit:true` | circuit group + preserved `raw_prescription`; parsed child prescriptions are held for Exercise-match review (§6) |
| numbered warmup/cooldown text | workout-level `warmup_text`/`cooldown_text`; selected-step refs preserved separately |

All sixteen survive with meaning intact; the only one that intentionally stays unstructured is the multiline text-circuit, which routes to human review rather than a lossy auto-parse.

---

## 6. What stays raw vs. structured (the confidence rule)

- **Auto-structure** only high-confidence, unambiguous forms (the `NxM`, `Nx Ms`, ranges, per-side markers, explicit rest/tempo cues above).
- **Keep raw + flag for review** anything ambiguous: multiline circuit children without source Exercise IDs, unlabeled multi-item groups, qualitative-only load, and anything the parser scores low-confidence.
- A captured circuit proves that TrueCoach may set `is_circuit = true` on one custom WorkoutItem whose multiline `info` contains its child instructions. Create the circuit group automatically, but never attach parsed child lines to referenced movements without a high-confidence match or coach confirmation.

This is the mechanism that keeps imports from silently corrupting programs — the concern the scope doc raises about the parser.

---

## 7. Per-set variation & week-over-week progression

- **Per-set variation** (set 1 vs set 2 differ): `sets.per_set` = an array of partial overlays, e.g. `[{target:{value:12}},{target:{value:10},load:{...}}]`. Absent → uniform.
- **Progression** rides the *existing* hierarchy: weeks and workouts already exist, so week-2's version of an exercise is simply a different `movement_block_item` row with its own prescription. No new progression table is required for v1. An optional `progression_note text` can annotate intent ("+5 lb from last week"). *Cross-week progression rules (auto-increment) are deferred — flagged as open until validated against a full Tim program that actually uses them.*

---

## 8. Boundaries (explicitly out of this model)

- **Athlete set-level logging** (actual reps/load/RPE per set) is a **separate** model. Today there is no set-level logging in schema or data (`user_workout_movements` is per-item and empty). Prescribed targets must never be overwritten by performed values — keep them in distinct tables.
- **Classification tags** (`{type, focus, progression}` currently squatting in `default_dose`) are **not** prescription — they're movement/block metadata. Migration moves them to tags, not into `prescription`.

---

## 9. Migration from today's `default_dose`

1. Rows with `{sets,reps,rest_seconds}` → populate `prescription.target`/`sets`/`rest` and synthesize `raw_prescription` (`"3 × 10, 60s rest"`).
2. Rows with `{type,focus,progression}` → move to movement/block **tags**; do **not** put in `prescription`.
3. Reconcile the legacy `Intensity` struct fields into the same model; retire the parallel path.
4. Keep `default_dose` temporarily for rollback, then drop after verification. (Migration is timestamped per project convention; not run as part of this design.)

---

## 10. How it serves import (the payoff)

The canonical import bundle in `truecoach-json-contract-templates.md` already carries `raw_prescription`, `groups[]`, `source_linked`/`source_is_circuit`, and `source_snapshot` per item. This model is a **direct destination** for that bundle: `raw_prescription` → column; `groups` → `movement_block_item_groups`; `source_snapshot` → column; confident parses → `prescription` overlay; everything else → raw + review flag. One model, filled by both the coach builder and every import path (Excel/Sheets/TrueCoach).

---

## 11. Open items before sign-off

- Validate this model end-to-end against **2–3 full Tim programs** (the standing Phase 0 gate). Evidence so far is one program family.
- Collect real examples still missing from the evidence set: **RPE targets, %-of-max, rep ranges by set, circuit rounds/rest and source-linked children, and week-over-week progression** — confirm the `load.kind` enum and progression stance hold.
- Confirm the grouping table vs. inline-columns choice with whoever builds the drag-and-drop editor (Phase 2), since it's the structure they'll mutate most.
- Decide units policy (store as entered — lb/kg/y/m — with a canonical field for math, or normalize on write).
```
