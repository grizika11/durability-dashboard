# TrueCoach → Durability Program Model

**Status:** Evidence-backed working model · July 23, 2026  
**Purpose:** Compact design brief for review and discussion. The JSON below is sanitized and intentionally reduced to the fields that establish the model.

## What we learned

TrueCoach stores a Program as a flat, relative timeline:

```text
Program
└── Workout                      horizontal placement
    └── WorkoutItem              vertical placement
        └── Exercise?            reusable source material
```

- The **Program** records ownership, sharing, timeline extent, and referenced Workout IDs.
- A **Workout** belongs to a Program. Its `position` places it on the horizontal program timeline; `order` distinguishes multiple Workouts in the same position.
- A **WorkoutItem** belongs to one Workout. Its `position` controls vertical order inside that Workout.
- A WorkoutItem may reference a reusable **Exercise** through `exercise_id`.
- Supersets are recoverable from ordered `linked` chains.
- Circuits can be stored as a single `is_circuit: true` WorkoutItem whose multiline `info` contains the child instructions.

## Small source examples

### Program

```json
{
  "id": "program-1",
  "name": "Example Program",
  "organization_id": "org-1",
  "trainer_id": "trainer-1",
  "shared": true,
  "highest_position": 6,
  "workout_ids": ["workout-1", "workout-2"]
}
```

`highest_position` is retained timeline extent, not necessarily the current maximum occupied position. In the drag capture it increased from 3 to 6 and remained 6 after both Workouts moved left.

### Workout

```json
{
  "id": "workout-2",
  "program_id": "program-1",
  "title": "Strength Session",
  "due": null,
  "position": 4,
  "order": 2,
  "rest_day": false,
  "warmup": null,
  "cooldown": null,
  "workout_item_ids": ["item-1", "item-2"]
}
```

Here, `position: 4` means the fourth relative program slot. `order: 2` means this is the second Workout in that slot. Template Workouts had `due: null`; calendar dates enter when a Program is assigned.

### Superset items

```json
[
  {
    "id": "item-1",
    "workout_id": "workout-2",
    "position": 1,
    "name": "Push-Up",
    "info": "3x10",
    "exercise_id": "exercise-1",
    "linked": true,
    "is_circuit": false
  },
  {
    "id": "item-2",
    "workout_id": "workout-2",
    "position": 2,
    "name": "Pull-Up",
    "info": "3x8",
    "exercise_id": "exercise-2",
    "linked": false,
    "is_circuit": false
  }
]
```

After sorting by `position`, `linked: true` connects the current item forward. The first `linked: false` item closes the group.

### Circuit item

```json
{
  "id": "item-3",
  "workout_id": "workout-1",
  "position": 3,
  "name": "Testing Circuit",
  "info": "5 Pushups\n10 Pullups\n10 XYZ",
  "exercise_id": null,
  "linked": false,
  "is_circuit": true
}
```

The circuit is identified, but its children are serialized inside a string rather than stored as referenced Exercise rows. That string is still parseable as a small domain-specific language.

## Lossless coverage audit

Every observed field needs one of four treatments:

```text
normalize   → becomes a first-class Durability field
derive      → calculated deterministically from source fields
review      → parsed candidate requiring confirmation
snapshot    → retained verbatim as provenance when no destination field exists yet
```

| TrueCoach data | Durability treatment |
|---|---|
| Program ID, name, description | Normalize to template identity and content |
| Organization/trainer IDs | Normalize to organization ownership and creator attribution |
| `shared`, `sync_enabled`, `can_toggle_sync` | Preserve as source policy metadata; do not copy TrueCoach's access policy blindly |
| `highest_position` | Normalize to retained ProgramRevision duration/extent |
| Nullable/inconsistent `length` | Snapshot; do not use as timeline authority |
| Program tags and assignment IDs | Normalize when resolved; otherwise retain IDs in staging |
| Program and child timestamps | Preserve for provenance/incremental sync; never rely only on parent `updated_at` |
| Workout `position` and `order` | Normalize to ProgramDay number and within-day Workout order |
| Missing positions | Derive blank/unscheduled days within the retained extent |
| `rest_day` and instructions | Normalize as explicit rest, distinct from a blank day |
| Workout title, warmup, cooldown | Normalize as Workout content |
| Warmup/cooldown selected exercises | Preserve embedded references; resolve only when their identity is proven |
| `hidden` | Normalize to visibility state |
| `due`, `client_id`, state | Template values remain provenance; populated client values belong to assignment/execution records |
| `note_id`, `comment_ids` | Resolve into note/comment entities when available; otherwise retain source references |
| Generated `short_description` HTML | Snapshot only; regenerate presentation from canonical groups/items |
| Mutation/display helpers (`new_comment`, `workout_items_count`, `program_name`, `edit_client_workout`) | Do not treat as canonical template structure; snapshot if present |
| Workout UUID | Snapshot only; it is not globally unique after duplication |
| Item ID, name, `info`, position | Normalize to ExercisePrescription identity, source name, raw prescription, and order |
| `exercise_id` | Resolve to an ExerciseDefinition; null remains a valid custom/unresolved prescription |
| `linked` | Derive explicit group membership after position sorting |
| `is_circuit` | Normalize to a circuit group; parse multiline children as reviewable candidates |
| Item state/result | Template values remain provenance; client results belong in execution records |
| Item attachments and `request_video` | Normalize to media/request descriptors or retain for media review |
| `assessment_id` | Resolve to an assessment reference if that feature is in scope; otherwise snapshot |
| `selected_exercises` | Preserve verbatim until its relationship semantics are proven |
| Exercise name/description | Normalize to ExerciseDefinition |
| Exercise `default`, trainer/org ownership | Normalize to global-versus-organization library ownership |
| Exercise URL, video partner, attachments | Normalize to media descriptors; actual file transfer is a separate authorized step |
| Exercise tags | Normalize known keys and preserve unknown keys |

The full source object is also retained as `source_snapshot`. This is a safety net, not a substitute for the normalized fields above.

## Position rules

```text
Workout.position       → relative program-day slot
Workout.order          → ordering within the same slot
WorkoutItem.position   → vertical order within its parent Workout
Program.highest_position → retained timeline duration/extent
```

Do not use `program.workout_ids` array order as presentation order. Fetch the referenced Workouts and sort by:

```text
position ASC, order ASC, source ID ASC
```

For a seven-day display, the expected projection from a one-based position is:

```text
week = floor((position - 1) / 7) + 1
day  = ((position - 1) % 7) + 1
```

The relative-position behavior is proven through positions 1–6. A drag across the Week 1 → Week 2 boundary remains the final direct check of the seven-column projection.

## Proposed Durability hierarchy

```text
ProgramTemplate
└── ProgramRevision                  immutable once published
    └── ProgramDay                   relative day, not a calendar date
        ├── rest / recovery / unscheduled
        └── Workout
            └── WorkoutGroup
                └── ExercisePrescription
                    └── ExerciseDefinition

ProgramAssignment                    client + revision + start date
└── UserWorkout                      concrete scheduled date
    └── UserExerciseResult
        └── UserSetResult
```

The layers mean:

- **ExerciseDefinition** is reusable source material: name, video, instructions, equipment, and aliases.
- **ExercisePrescription** is one prescribed occurrence: sets, reps, time, load, tempo, side, rest, cues, and the original raw text.
- **WorkoutGroup** is an execution composition: `single`, `superset`, `circuit`, or `interval`.
- **Workout** is an ordered collection of groups.
- **ProgramDay** gives the relative schedule explicit meaning.
- **ProgramRevision** freezes what was assigned.
- **ProgramAssignment** binds an exact revision to a Client and a calendar start date.

### Fit against the live Durability schema

This is an extension of the existing skeleton, not a separate replacement:

| Existing Durability structure | Reuse | Required extension |
|---|---|---|
| `programs` | Program identity and description | Organization/owner, template identity, draft/published revisions |
| `program_weeks` | Coach-facing week grouping | Derivation provenance and optional semantic week labels |
| `program_workouts` | Workout identity/content | Relative day, same-day order, rest/visibility/warmup/cooldown fields |
| `program_workout_blocks` + `movement_blocks` | Ordered Workout composition | Explicit group kind, rounds, group rest, revision-safe ownership |
| `movement_block_items` | Exercise occurrence and basic dose | Raw prescription, structured overlay, group membership, tempo/load/side semantics |
| `movements` + `movement_content` | Exercise library and video/content | Global/org ownership, import provenance, aliases, media lifecycle |
| `user_programs` | Assignment root | Exact ProgramRevision, repeatable/non-destructive assignments |
| `user_workouts` | Scheduled Client Workout | Immutable prescription snapshot and safe history |
| `user_workout_movements` | Per-exercise result starting point | Actual prescribed-occurrence link and performed values |
| No current equivalent | — | `UserSetResult` for set-level completion |

The live schema cannot store the full normalized model losslessly **without these extensions**. The importer should therefore write to staging first and publish only after the destination migrations and validation rules exist.

## Key composition/import rule

```text
Standalone WorkoutItem
→ single group containing one ExercisePrescription

linked=true → ... → linked=false
→ linked-set group containing the linked ExercisePrescriptions
→ present as a superset only when source/UI evidence supports that label

is_circuit=true with multiline info
→ circuit group preserving the complete raw instructions

Parseable circuit lines
→ candidate child ExercisePrescriptions, matched to Exercises when confident
```

A canonical circuit can therefore become:

```json
{
  "type": "circuit",
  "title": "Testing Circuit",
  "raw_instructions": "5 Pushups\n10 Pullups\n10 XYZ",
  "exercises": [
    { "source_name": "Pushups", "reps": 5, "movement_id": "movement-1" },
    { "source_name": "Pullups", "reps": 10, "movement_id": "movement-2" },
    { "source_name": "XYZ", "reps": 10, "movement_id": null }
  ]
}
```

An unresolved child is retained with its source name and sent to import review; it is never silently discarded or guessed.

## Calendar mapping

Program templates remain relative:

```text
ProgramDay.day_number = Workout.position
```

An assignment supplies the calendar anchor:

```text
scheduled_date = assignment.starts_on + (day_number - 1 days)
```

This lets the client application answer “What am I doing today?” using concrete `UserWorkout.scheduled_date` values—without fuzzy date matching.

## Design guardrails

1. Preserve every source ID as an opaque string and retain import provenance.
2. Preserve original prescription/circuit text even after parsing.
3. Treat empty, explicit rest, and recovery days as different states.
4. Keep Exercise definitions separate from their prescribed occurrences.
5. Make groups explicit in Durability instead of re-deriving them in every UI.
6. Keep prescribed work separate from completed Exercise and Set results.
7. Assign Clients an immutable ProgramRevision so later edits do not rewrite history.

## Current conclusion

We have enough evidence to build a lossless structural importer for Tim's Program templates:

```text
TrueCoach JSON
→ canonical import document
→ parsing and Exercise matching
→ review of unresolved details
→ immutable Durability ProgramRevision
```

Perfectly structuring every free-text instruction is not required to begin. The parser can extract high-confidence patterns while preserving the raw source as the authoritative fallback.

This completeness claim applies to **Tim's Program templates and Exercise references**: they can be imported without discarding observed source data. It does not yet claim a complete migration of historical assignments, Client workout results, uploaded media files, comments/notes, or completion history; those source contracts remain incomplete or separately scoped.
