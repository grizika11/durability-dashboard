# Example Rich Program: source-to-canonical mapping

This is an independently authored expectation for the Olga proof fixture. The
source was sanitized: real Program, Workout, WorkoutItem, Exercise, and
warm-up/cool-down Exercise IDs were replaced with stable fixture IDs; the
program name was changed to **Example Rich Program**. Exercise names and all
prescription, warm-up, and cool-down text remain exact source text.

## Structural accounting

| Source workout | Relative day | Source items | Canonical components |
| --- | ---: | --- | --- |
| `workout-1` | 1 | `item-1` through `item-8` | Four `linked_set` components: 1–2, 3–4, 5–6, 7–8 |
| `workout-2` | 2 | `item-9` through `item-16` | Four `linked_set` components: 9–10, 11–12, 13–14, 15–16 |

Every source WorkoutItem has `linked: true` followed by one item with
`linked: false`; each pair therefore becomes one `linked_set` component. No
source circuit, standalone item, explicit rest day, gap, or same-day second
workout is present in this fixture.

## Source item accounting

| Source item | Canonical component | Source Exercise reference | Leading prescription interpreted |
| --- | --- | --- | --- |
| `item-1` Cable Pull Through | day 1, component 1 | `exercise-1` | 3 sets × 10 reps; 25–35 lb start range |
| `item-2` Band Tall Kneel Pallof Press Iso | day 1, component 1 | `exercise-2` | 3 sets × (2 × 15s); per side; 5s between reps |
| `item-3` DB Goblet Split Squat Iso | day 1, component 2 | `exercise-3` | 3 sets × (2 × 15s); alternating sides |
| `item-4` DB Floor Press | day 1, component 2 | `exercise-4` | 3 sets × 12 reps; 15–25 lb range |
| `item-5` Slider Hamstring Extension | day 1, component 3 | `exercise-5` | 3 sets × 8 reps; 3s eccentric cue |
| `item-6` TRX Row | day 1, component 3 | `exercise-6` | 3 sets × 12 reps |
| `item-7` TRX 1-Leg RDL | day 1, component 4 | `exercise-7` | 3 sets × 8 reps |
| `item-8` Incline Tall Plank | day 1, component 4 | `exercise-8` | 3 sets × 8 reps; per side |
| `item-9` Wall Sit | day 2, component 1 | `exercise-9` | 3 sets × 45s |
| `item-10` Mini-Band Knees Bent Star Plank | day 2, component 1 | `exercise-10` | 3 sets × 15s |
| `item-11` Mini-Band Mid Lateral Walk | day 2, component 2 | `exercise-11` | 3 sets × 10y |
| `item-12` Band Standing Skier Pull-Down | day 2, component 2 | `exercise-12` | 3 sets × 12 reps; 3s eccentric cue |
| `item-13` Wall Stork Iso | day 2, component 3 | `exercise-13` | 3 sets × 15s |
| `item-14` Landmine Tall Kneel Press | day 2, component 3 | `exercise-14` | 3 sets × 12 reps; 5–15 lb start range |
| `item-15` Tall Plank to All Fours Rockback | day 2, component 4 | `exercise-15` | 3 sets × 10 reps |
| `item-16` DB Farmer Carry | day 2, component 4 | `exercise-16` | 3 sets × 40y; 20–30 lb range |

## Interpretation boundaries

- The leading `sets × target` form, clear side directions, clear weight
  ranges, `Rest 5s between reps`, and `Lower/Return for 3s` are high-confidence
  structured values.
- Equipment, setup, pads, bands, boxes, qualitative coaching directions, and
  body-focus language remain exact source segments. They are preserved as
  `equipment_setup`, `cues`, or `unparsed_segments`; no semantics are invented.
- `3x (2x15s)` means 3 outer sets with a nested count of 2 duration targets of
  15 seconds. It does **not** claim whether the inner count means sides,
  repetitions, or holds; the explicit side wording remains separate.
- The fixture contains source Exercise references only. It intentionally has an
  empty `exercises` collection because the captured source did not include full
  Exercise records. A later match/import stage may resolve `source_exercise_id`
  to a Durability ExerciseDefinition.
- Warm-up/cool-down selected-exercise arrays are mapped to canonical embedded
  references: `{ source_id, name }`. These preserve the source selection
  evidence without claiming that the referenced Exercise has already been
  resolved to a Durability ExerciseDefinition.

## Expected result

- 2 source Workouts → 2 canonical Workouts.
- 16 source WorkoutItems → 8 canonical WorkoutComponents → 16 canonical
  ExercisePrescriptions.
- 0 source WorkoutItems are dropped or duplicated.
- No source privacy-sensitive values are retained.
