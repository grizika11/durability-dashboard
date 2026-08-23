# TrueCoach Program Import Contract

**Status:** Frozen for the Olga proof fixture. Contract changes require coordinator review.

## Goal

Transform a sanitized TrueCoach compound JSON document into deterministic, vendor-neutral Durability JSON without silently dropping source information.

```text
TrueCoach JSON
→ timeline normalization
→ WorkoutComponent reconstruction
→ prescription parsing
→ canonical Durability JSON
→ validation report
```

The first proof is pure JavaScript. It performs no network requests, Supabase calls, file writes, or React rendering.

## Terminology

```text
ProgramTemplate
└── ProgramDay
    └── Workout
        └── WorkoutComponent
            └── ExercisePrescription
                └── optional ExerciseDefinition reference
```

`WorkoutComponent` is the agreed name. Do not introduce `WorkoutGroup` in new code.

## Source fixture envelope

The sanitized fixture has this top-level shape:

```json
{
  "program": {},
  "workouts": [],
  "workout_items": [],
  "exercises": []
}
```

All source IDs are represented as strings. Exercise definitions may be absent when only the WorkoutItem reference was captured.

## Canonical output envelope

Optional fields use explicit `null` or empty arrays; never `undefined`.

```json
{
  "format_version": 1,
  "source": {
    "system": "truecoach",
    "program_id": "program-1",
    "program_name": "Example Rich Program"
  },
  "program": {
    "source_id": "program-1",
    "name": "Example Rich Program",
    "description": null,
    "duration_days": 2,
    "days": []
  },
  "issues": [],
  "manifest": {
    "source_workout_count": 0,
    "source_item_count": 0,
    "canonical_workout_count": 0,
    "canonical_prescription_count": 0
  }
}
```

### ProgramDay

```json
{
  "day_number": 1,
  "day_type": "training",
  "workouts": []
}
```

Allowed `day_type` values:

- `training` — one or more non-rest Workouts.
- `rest` — an explicit TrueCoach rest-day Workout.
- `unscheduled` — no Workout occupies this retained timeline position.

Generate days from `1` through `program.highest_position`. Do not collapse gaps.

### Workout

```json
{
  "source_id": "workout-1",
  "title": "Day 1",
  "order_within_day": 1,
  "rest_day": false,
  "rest_day_instructions": "",
  "warmup": null,
  "warmup_selected_exercises": [],
  "cooldown": null,
  "cooldown_selected_exercises": [],
  "hidden": false,
  "components": []
}
```

Selected warmup/cooldown references are preserved as embedded source references:

```json
{
  "source_id": "warmup-step-1",
  "name": "Cat-Cow"
}
```

Do not assume these IDs resolve to canonical ExerciseDefinition IDs.

Sort Workouts by numeric `position`, then numeric `order`, then source ID. Do not use `program.workout_ids` array order as presentation order.

### Structural WorkoutComponent

`buildWorkoutComponents` produces structural components before prescription parsing:

```json
{
  "type": "single",
  "position": 1,
  "source_item_ids": ["item-1"],
  "source_items": []
}
```

Allowed component types for this proof:

- `single`
- `linked_set`
- `circuit`

Rules:

- Sort WorkoutItems by numeric `position`.
- A standalone `linked: false`, `is_circuit: false` item becomes `single`.
- A chain continues forward while the current item has `linked: true`; the first following `linked: false` item closes `linked_set`.
- An `is_circuit: true` item becomes `circuit` and preserves its complete raw `info`.
- Circuit status takes precedence over standalone interpretation.
- Every source WorkoutItem must belong to exactly one component.
- Invalid or ambiguous structures produce issues; they are not silently repaired.

### Canonical WorkoutComponent

The integration layer converts `source_items` into prescriptions:

```json
{
  "type": "linked_set",
  "position": 1,
  "source_item_ids": ["item-1", "item-2"],
  "raw_instructions": null,
  "exercise_prescriptions": []
}
```

A circuit component additionally carries the original item title:

```json
{
  "type": "circuit",
  "position": 1,
  "source_item_ids": ["item-1"],
  "source_name": "Sit-Up + Double Under",
  "raw_instructions": "50-40-30-20-10\nSit-Up\nDouble Under*\n\n*sub 1x tuck jumps or 2x  jumping jacks",
  "exercise_prescriptions": []
}
```

For a raw circuit, `raw_instructions` is byte-for-byte equal to the source `info`. Protocol, rest, station, scheme, and `*`-note lines stay in that text and are not emitted as ExercisePrescriptions. This includes corpus headers such as `21min AMRAP`, `5 RFT` / `8 RFT` / `10 RFT`, `1:00 at each station:`, and `Max Reps in 20min`. Leading and trailing distance, duration, and load suffixes (`400m Run`, `Run 400m`, `40s x Plank`, `10 Bench Press 135#`) are stripped from the movement name and stored on the prescription. `10RL` / `10LR` become `side: { scope: "per_side" }`; individual `15R` / `15L` lines keep a clean name and leave the R/L token in `unparsed_segments` plus `prescription.raw` rather than becoming bilateral. `selected_exercises` may resolve a candidate's `source_exercise_id` and canonical name when the match is unique after conservative normalization; unused selected exercises are never synthesized.

### ExercisePrescription

```json
{
  "source_item_id": "item-1",
  "source_line_number": null,
  "source_exercise_id": "exercise-1",
  "source_name": "Push-Up",
  "position": 1,
  "prescription": {
    "raw": "3x10",
    "parse_status": "parsed",
    "sets": 3,
    "target": {
      "kind": "reps",
      "value": 10,
      "nested": null,
      "unit": null
    },
    "side": null,
    "load": null,
    "tempo": null,
    "rest": null,
    "cues": null,
    "equipment_setup": null,
    "unparsed_segments": []
  }
}
```

Allowed `parse_status` values:

- `parsed`
- `partial`
- `raw`

The original `raw` string is always preserved exactly for non-circuit prescriptions. A circuit exercise with no dosage uses an empty prescription (`raw: ""`) so the movement name is not duplicated as the dose; the complete circuit text remains on `raw_instructions`.

Structured prescription sub-shapes for this proof:

```json
{
  "target": {
    "kind": "reps",
    "value": 10,
    "nested": null,
    "unit": null
  },
  "side": {
    "scope": "per_side"
  },
  "load": {
    "kind": "weight",
    "value": null,
    "min": 25,
    "max": 35,
    "unit": "lb",
    "qualifier": "start at",
    "text": null
  },
  "tempo": {
    "eccentric_s": 3,
    "pause_bottom_s": null,
    "concentric_s": null,
    "pause_top_s": null,
    "raw": "Lower for 3s"
  },
  "rest": {
    "scope": "between_reps",
    "seconds": 5
  }
}
```

Allowed target kinds for this proof are `reps`, `duration`, `distance`, and `custom`. Compact units retain the source convention (`s`, `y`, `m`, `lb`, `kg`).

For nested `3x (2x15s)`, use:

```json
{
  "sets": 3,
  "target": {
    "kind": "duration",
    "value": null,
    "unit": null,
    "nested": {
      "count": 2,
      "kind": "duration",
      "value": 15,
      "unit": "s"
    }
  }
}
```

Allowed side scopes are `per_side` and `alternating`.

Allowed load kinds for this proof are `weight`, `qualitative`, and `free_text`. A weight range uses `min`/`max`; qualitative guidance retains its exact text in `text`.

Allowed rest scopes for this proof are `between_reps`, `between_sets`, `between_exercises`, `between_rounds`, and `between_components`.

`cues` and `equipment_setup` are nullable strings for this proof. When several adjacent source segments belong to equipment/setup, join their exact trimmed text in source order with `" | "`. Example:

```json
{
  "equipment_setup": "Red or blue band | Pad",
  "cues": "Feel this in core & shoulders"
}
```

## Function contracts

### `buildWorkoutComponents(workoutItems)`

```js
{
  components: Array<StructuralWorkoutComponent>,
  issues: Array<ImportIssue>
}
```

The function is deterministic and does not mutate input.

### `normalizeTrueCoachTimeline(workouts, highestPosition)`

```js
{
  days: Array<ProgramDayWithSourceWorkouts>,
  issues: Array<ImportIssue>
}
```

The function preserves empty positions through `highestPosition`, sorts same-day Workouts by `order`, and does not mutate input.

### `parsePrescription(rawText)`

Returns the `prescription` object described above. Unknown text is preserved in `unparsed_segments`.

### `parseCircuitChildren(rawText, selectedExercises = [])`

```js
{
  children: [
    {
      "source_line_number": 1,
      "raw": "5 Pushups",
      "source_name": "Pushups",
      "source_exercise_id": null,
      "prescription": {}
    }
  ],
  issues: []
}
```

The function produces candidates only. It does not assign Durability Movement IDs. Protocol/instruction lines are skipped, including duration-prefixed AMRAP/RFT headers, clocked station lines, and max-reps time caps. Leading and trailing distance, duration, and `#` load suffixes are stripped before matching `selected_exercises`. Individual R/L count prefixes are not treated as per-side. `selected_exercises` is optional identity evidence, not an authoritative child list.

### `translateTrueCoachProgram(source)`

Returns the complete canonical output envelope.

### `validateCanonicalProgram(source, canonical)`

Returns:

```js
{
  valid: boolean,
  issues: Array<ImportIssue>,
  counts: {
    source_workouts: number,
    canonical_workouts: number,
    source_items: number,
    accounted_source_items: number,
    canonical_prescriptions: number
  }
}
```

## ImportIssue

```json
{
  "code": "DUPLICATE_ITEM_POSITION",
  "severity": "warning",
  "source_type": "workout_item",
  "source_id": "item-2",
  "message": "Two WorkoutItems share position 2."
}
```

Allowed severity values are `warning` and `error`.

## Required invariants

1. Every source Workout is accounted for exactly once.
2. Every source WorkoutItem is assigned to exactly one WorkoutComponent.
3. Source IDs are opaque strings.
4. All raw prescription/circuit text is preserved.
5. JSON array order is never treated as canonical source order when explicit positions exist.
6. Output is deterministic and JSON-serializable.
7. Parsing ambiguity is represented as data, never hidden.
8. The translator never mutates its input.

## Privacy boundary

Committed fixtures must contain no:

- cookies or authorization headers;
- access/refresh tokens;
- signed upload/download URLs;
- email addresses or client identifiers;
- raw HAR metadata;
- private media URLs.

The private source capture remains outside the repository.
