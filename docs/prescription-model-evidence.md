# Prescription Model Evidence Set

## Purpose

This document collects sanitized, representative prescriptions from Tim's real TrueCoach programming. It is an evidence set for designing and validating Durability's prescription model; it is not the finalized schema.

The governing test is:

> Can Durability preserve the instruction's practical meaning, let a coach edit it naturally, render it clearly to an athlete, and retain the original source text when structured interpretation is incomplete?

## Source relationship semantics

The captured source graph is:

```text
Program
└── workout_ids[] → Workout session/container
    └── workout_item_ids[] → prescribed WorkoutItem occurrences
        └── optional exercise_id → reusable Exercise definition/media
```

Important identity and ordering rules:

- `Program.workout_ids` reference complete Workout containers, not blocks.
- `Workout.position` places the Workout on the flat Program timeline.
- `WorkoutItem.workout_id` identifies the parent Workout.
- `WorkoutItem.position` is vertical order within that parent and resets to 1 for each Workout.
- `WorkoutItem.id` identifies one prescribed occurrence, not the reusable exercise.
- `WorkoutItem.exercise_id`, when present, references the reusable Exercise definition.
- The same Exercise can appear in many WorkoutItems with different prescriptions.
- Source IDs may be negative or change JSON type across requests; treat them as opaque strings.

## Evidence set 1 — observed prescription forms

The examples below are sanitized but preserve the source grammar.

| Capability | Representative source text | What must be preserved or interpreted |
|---|---|---|
| Exact sets and reps | `3x10` | Sets 3, reps 10, raw text. |
| Timed hold | `3x45s` | Sets 3, duration 45 seconds. |
| Nested timed effort | `3x (2x15s)` | Three sets, two timed efforts per set, 15 seconds each; interpretation should be reviewable. |
| Distance | `3x40y` | Sets 3, distance 40 yards. |
| Per-side | `3x8 | Reps/side` | Side scope in addition to sets/reps. |
| Alternating sides | `3x (2x15s) | Alternate sides` | Side sequencing, not merely `per_side=true`. |
| Load range | `Start at 25-35 lb` | Range, unit, and qualifier `start at`. |
| Qualitative load | `2 DB (moderate to heavy)` | Equipment count/type and nonnumeric intensity text. |
| Equipment/setup | `Red or blue band | Pad` | Multiple allowed equipment variants and setup aid. |
| Placement/setup | `Start at 18\" Box` | Equipment dimension and starting setup. |
| Tempo | `Lower for 3s` | Eccentric phase duration, originally expressed as a cue. |
| Multi-phase tempo | `3s hold at top/3s down` | Hold and eccentric durations. |
| Intra-effort rest | `Rest 5s between reps` | Rest scope matters: between repetitions, not sets or exercises. |
| Coaching intent | `Feel this in core & shoulders` | Free-text cue; not necessarily an analytics body-region field. |
| Linked group | Ordered `true → false` pair | Recoverable multi-item group after sorting by item position. |
| Multiline text circuit | `is_circuit:true`; `5 Pushups\n10 Pullups\n10 XYZ` | Circuit identity is explicit, while child instructions remain embedded in one raw `info` string with no child Exercise IDs. |
| Warmup/cooldown | Numbered multiline text plus optional selected-exercise references | Raw sequence and references; references may be empty even when text is populated. |

## What TrueCoach structures versus leaves as text

TrueCoach provides dependable structure for:

- Program, Workout, WorkoutItem, and optional Exercise identity;
- parent relationships;
- Workout timeline placement;
- item order within a Workout;
- forward-linked multi-item groups;
- the raw `name` and `info` strings.

Sets, reps, duration, distance, load, tempo, rest scope, side behavior, equipment, and coaching cues are primarily embedded in `WorkoutItem.info`. Generated HTML such as `short_description` is presentation output and is not canonical prescription data.

## Initial Durability modeling implications

The evidence supports a hybrid model:

1. Always retain `raw_prescription` and the raw source snapshot.
2. Parse common targets into structured, editable fields only when confidence is sufficient.
3. Represent target kind explicitly: repetitions, duration, distance, or another/custom target.
4. Allow nested effort structure such as repeated timed holds within a set.
5. Represent side scope and side sequencing separately.
6. Represent rest with an explicit scope: between reps, sets, exercises, rounds, or groups.
7. Keep equipment/setup and coaching cues available as text even if some equipment is normalized for search.
8. Represent linked groups explicitly in Durability while retaining source grouping evidence.
9. Preserve multiline text circuits losslessly and require review before converting lines into referenced movements.
10. Keep prescribed targets separate from athlete-performed set logging.

## Coverage status

| Requirement | Evidence status |
|---|---|
| Exact sets/reps | Observed |
| Duration/time-based work | Observed |
| Distance | Observed |
| Per-side and alternating sides | Observed |
| Load ranges and qualitative load | Observed |
| Equipment/setup | Observed |
| Tempo | Observed |
| Scoped rest | Observed for between-repetition rest |
| Linked supersets/groups | Observed and reconstructable |
| Multiline text circuit | `is_circuit:true` observed; child Exercise references, rounds, and rest metadata remain unknown |
| RPE target | Not yet represented in this evidence set |
| Percentage of max | Not yet represented in this evidence set |
| Rep ranges | Not yet represented in this evidence set |
| Per-set variation | Not yet represented in this evidence set |
| Explicit rounds/group rest | Not yet represented in this evidence set |
| Week-over-week progression | Not yet compared across the full program |
| Athlete actual set logging | Not present in the captured template data or current Durability schema |

## Next evidence to collect

1. Resolve every Workout in the first selected program and compare repeated exercises across later weeks to characterize progression.
2. Select a second program containing RPE, percentage loading, rep ranges, or differing targets by set.
3. Capture a circuit with explicit rounds/rest or source-linked child Exercises; the current circuit proves `is_circuit:true` plus multiline raw children, but not richer execution metadata.
4. Select a third program only if it adds prescription forms not covered by the first two.

The Phase 0 prescription-model checklist remains open until a proposed model can encode these cases, round-trip them without practical meaning loss, and pass review against two or three representative programs.
