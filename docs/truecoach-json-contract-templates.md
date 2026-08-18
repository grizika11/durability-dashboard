# TrueCoach JSON Contract Templates

These sanitized templates summarize the runtime shapes observed in the TrueCoach HAR investigation. They contain representative values rather than customer data.

## Conventions

- API base observed by the browser: `/proxy/api`.
- Response IDs are generally JSON numbers, including negative WorkoutItem IDs.
- Mutation requests sometimes serialize those same IDs as strings. Treat all source IDs as opaque strings during import.
- `null` indicates a field observed as nullable.
- Empty arrays are retained because the API commonly side-loads related resources even when none exist.
- Response envelopes are operation-scoped. A Program referenced in a Workout response may list several `workout_ids` while only the edited Workout is expanded.
- JSON array order is not authoritative for WorkoutItems. Sort by `position`.
- `Workout.position` and `WorkoutItem.position` have different scopes: the former places a Workout on the Program timeline; the latter orders items only within one `workout_id` and resets for each Workout.
- `WorkoutItem.id` identifies one prescribed occurrence. `WorkoutItem.exercise_id`, when non-null, references the reusable Exercise definition.

## Relationship summary

```text
Organization
├── Trainer → User
├── Client → User
├── Exercise
└── Program
    └── workout_ids[] → Workout
        └── workout_item_ids[] → WorkoutItem
            └── exercise_id? → Exercise
```

## Pagination metadata

```json
{
  "meta": {
    "page": 1,
    "total_pages": 2,
    "per_page": 25,
    "total_count": 50
  }
}
```

## Program

### Program object

```json
{
  "id": 2124000,
  "can_toggle_sync": true,
  "created_at": "2026-07-22T08:00:00.000Z",
  "description": null,
  "highest_position": 14,
  "length": null,
  "name": "Example Program",
  "organization_id": 62000,
  "program_assignment_ids": [],
  "shared": true,
  "sync_enabled": false,
  "trainer_id": 310000,
  "updated_at": "2026-07-22T08:30:00.000Z",
  "workout_ids": [609800001, 609800002],
  "program_tag_ids": []
}
```

Notes:

- `workout_ids` reference entire Workout containers, not blocks.
- `highest_position` is retained extent of the flat program timeline. A drag capture increased it as a Workout moved right and did not reduce it when all Workouts moved left again.
- `length` was inconsistent: the duplicate response returned a number, while a later side-loaded representation of the same Program returned null.
- Child Workout edits did not necessarily change `program.updated_at`.

### `GET /programs/{program_id}` response

```json
{
  "program_tags": [],
  "program": {
    "id": 2124000,
    "can_toggle_sync": true,
    "created_at": "2026-07-22T08:00:00.000Z",
    "description": null,
    "highest_position": 14,
    "length": null,
    "name": "Example Program",
    "organization_id": 62000,
    "program_assignment_ids": [],
    "shared": true,
    "sync_enabled": false,
    "trainer_id": 310000,
    "updated_at": "2026-07-22T08:30:00.000Z",
    "workout_ids": [609800001, 609800002],
    "program_tag_ids": []
  }
}
```

### `GET /programs?page=1&per_page=25` response

```json
{
  "program_tags": [],
  "programs": [
    {
      "id": 2124000,
      "can_toggle_sync": true,
      "created_at": "2026-07-22T08:00:00.000Z",
      "description": null,
      "highest_position": 14,
      "length": null,
      "name": "Example Program",
      "organization_id": 62000,
      "program_assignment_ids": [],
      "shared": true,
      "sync_enabled": false,
      "trainer_id": 310000,
      "updated_at": "2026-07-22T08:30:00.000Z",
      "workout_ids": [609800001, 609800002],
      "program_tag_ids": []
    }
  ],
  "meta": {
    "page": 1,
    "total_pages": 2,
    "per_page": 25,
    "total_count": 50
  }
}
```

### `PUT /programs/{program_id}` request

```json
{
  "program": {
    "name": "Updated Program Name",
    "length": null,
    "description": null,
    "sync_enabled": false,
    "shared": true,
    "highest_position": 14,
    "can_toggle_sync": true,
    "organization_id": "62000",
    "trainer_id": "310000"
  }
}
```

### Program duplication result

The duplicate request endpoint was not captured, but its result had this reduced shape:

```json
{
  "program": {
    "id": 2124001,
    "name": "Example Program (Copy)",
    "length": 2,
    "description": null,
    "updated_at": "2026-07-22T08:32:54.616Z",
    "created_at": "2026-07-22T08:32:54.616Z",
    "trainer_id": 310000,
    "organization_id": 62000,
    "highest_position": 2,
    "sync_enabled": false,
    "workout_ids": [609800101, 609800102]
  }
}
```

Observed duplication semantics:

- New Program ID.
- New Workout IDs.
- New WorkoutItem IDs.
- Copied Workout may retain the source Workout `uuid`.
- Shared Exercise-reference behavior is likely but not directly proven by the null-exercise sample.

### Program deletion

```text
DELETE /programs/{program_id}
Request body: none
Response: 204 No Content
```

Cascade, soft-delete, and child-detachment behavior remain unknown.

## Workout

### Workout object

```json
{
  "id": 609800001,
  "due": null,
  "short_description": "<p class='name-and-info'>A) Squat<br/>B1) Push-Up<br/>B2) Row<br/></p>",
  "created_at": "2026-07-22T08:00:00.000Z",
  "updated_at": "2026-07-22T08:30:00.000Z",
  "title": "Day 1",
  "state": "pending",
  "rest_day": false,
  "rest_day_instructions": "",
  "warmup": null,
  "warmup_selected_exercises": [],
  "cooldown_selected_exercises": [],
  "cooldown": null,
  "position": 1,
  "order": 1,
  "uuid": "00000000-0000-0000-0000-000000000000",
  "program_name": null,
  "hidden": false,
  "edit_client_workout": false,
  "client_id": null,
  "comment_ids": [],
  "note_id": null,
  "program_id": 2124000,
  "workout_item_ids": [-1346000001, -1346000002, -1346000003]
}
```

Meaning:

- `position`: relative program day/slot.
- `order`: ordering when several Workouts occupy one position. A same-position capture persisted two Workouts at `position = 4` with `order = 1` and `order = 2`.
- `due`: null on program templates; expected to become a date on client-specific instances.
- `short_description`: generated HTML presentation, not canonical structure.
- `uuid`: not globally unique across duplicated Workouts.

### `GET /workouts/{workout_id}` response

```json
{
  "comments": [],
  "workout_items": [
    {
      "id": -1346000001,
      "workout_id": 609800001,
      "name": "Squat",
      "info": "3 x 8",
      "result": "",
      "is_circuit": false,
      "state": "pending",
      "selected_exercises": [],
      "linked": false,
      "position": 1,
      "assessment_id": null,
      "created_at": "2026-07-22T08:00:00.000Z",
      "attachments": [],
      "exercise_id": 1001,
      "request_video": false
    }
  ],
  "workout": {
    "id": 609800001,
    "due": null,
    "short_description": "<p class='name-and-info'>A) Squat<br/></p>",
    "created_at": "2026-07-22T08:00:00.000Z",
    "updated_at": "2026-07-22T08:30:00.000Z",
    "title": "Day 1",
    "state": "pending",
    "rest_day": false,
    "rest_day_instructions": "",
    "warmup": null,
    "warmup_selected_exercises": [],
    "cooldown_selected_exercises": [],
    "cooldown": null,
    "position": 1,
    "order": 1,
    "uuid": "00000000-0000-0000-0000-000000000000",
    "program_name": null,
    "hidden": false,
    "edit_client_workout": false,
    "client_id": null,
    "comment_ids": [],
    "note_id": null,
    "program_id": 2124000,
    "workout_item_ids": [-1346000001]
  }
}
```

### Compound Workout mutation response

Workout creates and updates returned this envelope:

```json
{
  "clients": [],
  "comments": [],
  "programs": [
    {
      "id": 2124000,
      "name": "Example Program",
      "trainer_id": 310000,
      "organization_id": 62000,
      "workout_ids": [609800001, 609800002]
    }
  ],
  "program_tags": [],
  "workout_items": [],
  "workout": {}
}
```

The real `programs[]`, `workout_items[]`, and `workout` entries use the complete objects shown above. The envelope expands only resources relevant to the operation.

### `POST /workouts` request

```json
{
  "workout": {
    "created_at": null,
    "cooldown": null,
    "cooldown_selected_exercises": [],
    "hidden": false,
    "new_comment": "",
    "order": 1,
    "position": 1,
    "program_name": null,
    "rest_day": false,
    "rest_day_instructions": "",
    "state": null,
    "title": "Day 1",
    "updated_at": null,
    "uuid": null,
    "warmup": null,
    "warmup_selected_exercises": [],
    "workout_items_count": null,
    "client_id": null,
    "program_id": "2124000",
    "note_id": null,
    "workout_items": [
      {
        "attachments": [],
        "created_at": null,
        "info": "3 x 8",
        "is_circuit": false,
        "linked": false,
        "name": "Squat",
        "position": 1,
        "result": "",
        "selected_exercises": [],
        "state": "pending",
        "assessment_id": null,
        "exercise_id": "1001",
        "workout_id": null
      }
    ]
  }
}
```

### `PUT /workouts/{workout_id}` request

The PUT is a full-object update, not a sparse patch:

```json
{
  "workout": {
    "client_id": null,
    "cooldown": null,
    "cooldown_selected_exercises": [],
    "created_at": "2026-07-22T08:00:00.000Z",
    "due": null,
    "hidden": false,
    "new_comment": "",
    "note_id": null,
    "order": 1,
    "position": 1,
    "program_id": "2124000",
    "program_name": null,
    "rest_day": false,
    "rest_day_instructions": "",
    "state": "pending",
    "state_event": null,
    "title": "Updated Day 1",
    "updated_at": "2026-07-22T08:30:00.000Z",
    "uuid": "00000000-0000-0000-0000-000000000000",
    "warmup": null,
    "warmup_selected_exercises": [],
    "workout_items_count": null,
    "workout_items": [
      {
        "id": "-1346000001",
        "workout_id": "609800001",
        "attachments": [],
        "created_at": "2026-07-22T08:00:00.000Z",
        "info": "3 x 8",
        "is_circuit": false,
        "linked": false,
        "name": "Squat",
        "position": 1,
        "result": "",
        "selected_exercises": [],
        "state": "pending",
        "assessment_id": null,
        "exercise_id": "1001"
      }
    ]
  }
}
```

### Workout deletion

```text
DELETE /workouts/{workout_id}
Request body: none
Response: 204 No Content
```

## WorkoutItem

### WorkoutItem object

```json
{
  "id": -1346000001,
  "workout_id": 609800001,
  "name": "Squat",
  "info": "3 x 8 | RPE 7 | 60s rest",
  "result": "",
  "is_circuit": false,
  "state": "pending",
  "selected_exercises": [],
  "linked": true,
  "position": 1,
  "assessment_id": null,
  "created_at": "2026-07-22T08:00:00.000Z",
  "attachments": [],
  "exercise_id": 1001,
  "request_video": false
}
```

### Linked-group reconstruction

After sorting by `position`, `linked = true` means the current item continues forward into the next item. The first false item ends the group.

WorkoutItem position is parent-scoped. The stable placement key is `(workout_id, position)`, not `position` alone:

```json
[
  { "id": "item-a", "workout_id": "workout-1", "position": 1 },
  { "id": "item-b", "workout_id": "workout-1", "position": 2 },
  { "id": "item-c", "workout_id": "workout-2", "position": 1 }
]
```

```json
[
  { "position": 1, "name": "Standalone", "linked": false },
  { "position": 2, "name": "Superset 1", "linked": true },
  { "position": 3, "name": "Superset 2", "linked": false },
  { "position": 4, "name": "Three-item group 1", "linked": true },
  { "position": 5, "name": "Three-item group 2", "linked": true },
  { "position": 6, "name": "Three-item group 3", "linked": false }
]
```

Equivalent grouping:

```json
[
  {
    "items": [{ "position": 1, "name": "Standalone" }]
  },
  {
    "items": [
      { "position": 2, "name": "Superset 1" },
      { "position": 3, "name": "Superset 2" }
    ]
  },
  {
    "items": [
      { "position": 4, "name": "Three-item group 1" },
      { "position": 5, "name": "Three-item group 2" },
      { "position": 6, "name": "Three-item group 3" }
    ]
  }
]
```

The precise product label of a generic linked multi-item group cannot be inferred from `linked` alone: linked superset/giant-set examples retained `is_circuit = false`.

An explicitly labeled circuit was observed as one custom WorkoutItem with multiline `info`, rather than separately referenced child WorkoutItems:

```json
{
  "name": "Testing Circuit",
  "info": "5 Pushups\n10 Pullups\n10 XYZ",
  "exercise_id": null,
  "linked": false,
  "is_circuit": true,
  "position": 3
}
```

This proves the circuit marker and raw-child representation. It does not establish rounds, rest, or referenced child-Exercise encoding. Preserve the complete `info` string and route parsed child Exercise matches through review.

## Exercise

### Exercise object

```json
{
  "id": 1001,
  "default": false,
  "exercise_name": "Example Exercise",
  "description": null,
  "attachments": [
    {
      "attachmentUrl": "https://media.example.com/example.mov",
      "name": "example.mov",
      "size": 123456,
      "type": "video/quicktime"
    }
  ],
  "trainer_id": 310000,
  "organization_id": 62000,
  "tags": {
    "equipment": [],
    "level": [],
    "pattern": [],
    "plane": [],
    "primary_muscles": [],
    "secondary_muscles": [],
    "type": []
  },
  "url": "https://www.youtube.com/watch?v=example",
  "video_partner_name": null
}
```

Tag keys were not uniform across all exercises; absent keys should be treated as unknown or empty according to import policy.

### `GET /exercises` response

```json
{
  "exercises": [
    {
      "id": 1001,
      "default": false,
      "exercise_name": "Example Exercise",
      "description": null,
      "attachments": [],
      "trainer_id": 310000,
      "organization_id": 62000,
      "tags": {
        "pattern": [],
        "type": [],
        "primary_muscles": [],
        "plane": []
      },
      "url": null,
      "video_partner_name": null
    }
  ]
}
```

### `POST /exercises` request

```json
{
  "exercise": {
    "attachments": [],
    "exercise_name": "New Exercise",
    "url": "https://www.youtube.com/watch?v=example",
    "description": null,
    "video_partner_name": null,
    "organization_id": null,
    "trainer_id": null,
    "tags": {
      "pattern": [],
      "type": [],
      "primary_muscles": [],
      "plane": []
    }
  }
}
```

### `POST /exercises` response

```json
{
  "exercise": {
    "id": 1002,
    "default": false,
    "exercise_name": "New Exercise",
    "description": null,
    "attachments": [],
    "trainer_id": 310000,
    "organization_id": 62000,
    "tags": {
      "pattern": [],
      "type": [],
      "primary_muscles": [],
      "plane": []
    },
    "url": "https://www.youtube.com/watch?v=example",
    "video_partner_name": null
  }
}
```

The server assigned the current trainer and organization even though both request fields were null. External video URLs were not reliably normalized.

## Warmup and Cooldown

```json
{
  "id": 5001,
  "name": "Example Warmup",
  "description": "Warmup instructions",
  "organization_id": 62000,
  "trainer_id": 310000,
  "selected_exercises": [
    {
      "id": "embedded-step-id",
      "name": "Warmup step"
    }
  ]
}
```

Response envelopes:

```json
{
  "warmups": []
}
```

```json
{
  "cooldowns": []
}
```

Most warmup selected-step IDs did not resolve to canonical Exercise IDs. Preserve them as embedded step IDs unless independently resolved.

## Program assignment

### `POST /async/program_assignments` request

```json
{
  "id": "2124000",
  "client_ids": ["3200000"],
  "group_ids": [],
  "trainer_ids": [],
  "start_date": "2026-07-23",
  "start_position": 1,
  "notify_client": true
}
```

### Response

```json
{
  "body": "Program has been enqueued for assignment."
}
```

The response status was `202`. No job ID, assignment ID, result object, or polling URL was returned.

### Likely schedule materialization

Strongly implied, but not directly proven:

```text
due_date = start_date + (workout.position - start_position) days
```

## Client workout calendar

Observed request:

```text
GET /workouts
  ?client_id={client_id}
  &start_date=YYYY-MM-DD
  &end_date=YYYY-MM-DD
  &limit=1000
  &order=due:asc
```

Observed empty response:

```json
{
  "workouts": [],
  "meta": {
    "page": 1,
    "total_pages": 0,
    "per_page": 1000,
    "total_count": 0
  }
}
```

Assignment materialization was not observed in the focused capture.

## Organization

```json
{
  "id": 62000,
  "name": "Example Organization",
  "homepage_url": "https://example.com",
  "active_clients_count": 0,
  "can_whitelabel": false,
  "theme": "default",
  "subdomain": null,
  "links": {},
  "owner_id": 3600000,
  "pending_owner_id": null,
  "address_one": "",
  "address_two": null,
  "city": "",
  "region": "",
  "postal_code": "",
  "country": "",
  "phone_number": null,
  "freemium": false,
  "dismissed_freemium_modal": null,
  "stripe_connect_on_billing_platform": false,
  "text_color": "#000000",
  "country_code": null,
  "local_number": null,
  "image_id": 9001,
  "stripe_account_id": 0
}
```

## User

```json
{
  "id": 3600000,
  "first_name": "Example",
  "last_name": "User",
  "email": null,
  "pending_email": null,
  "birthday": null,
  "birthday_timestamp": null,
  "gender": null,
  "height": null,
  "weight": null,
  "units": null,
  "location": null,
  "timezone": "UTC",
  "timezone_offset": 0,
  "country": null,
  "phone_number": null,
  "country_code": null,
  "local_number": null,
  "trainer_id": 310000,
  "client_id": null,
  "image_id": null,
  "has_trainer": false,
  "demo": false,
  "in_person": false,
  "is_online": false,
  "is_mfp_connected": false,
  "terms_accepted": true,
  "email_verified_at": null,
  "has_pending_email_verification": false,
  "has_pending_invite": false,
  "invite_accepted_at": null,
  "invite_token": null
}
```

## Trainer

Trainer responses contain extensive subscription and UI state. The migration-relevant core is:

```json
{
  "id": 310000,
  "user_id": 3600000,
  "organization_id": 62000,
  "created_at": "2026-01-01T00:00:00.000Z",
  "active_clients_count": 0,
  "active_client_subscription_count": 0,
  "can_add_clients": true,
  "client_edit_workout": false,
  "has_access": true,
  "is_organization_owner": false,
  "super_admin": false,
  "settings": {},
  "links": {}
}
```

## Client

```json
{
  "id": 3200000,
  "user_id": 3600001,
  "trainer_id": 310000,
  "organization_id": 62000,
  "slug": "example-client",
  "client_type": "online",
  "state": "active",
  "created_at": "2026-01-01T00:00:00.000Z",
  "updated_at": "2026-07-22T00:00:00.000Z",
  "is_transferring": false,
  "hide_from_feed": false,
  "is_delinquent": null,
  "goals": "",
  "limitations": "",
  "equipment": "",
  "equipment_attachments": [],
  "settings": {},
  "links": {},
  "due": "",
  "due_date_locked": false,
  "completed_workouts_count": 0,
  "missed_sessions_count": 0,
  "compliance_rate_for_7_days": "0",
  "compliance_rate_for_30_days": "0",
  "compliance_rate_for_90_days": "0",
  "current_plan": "",
  "has_payment_method": false,
  "stripe_payment_source_id": null,
  "perks_available": false,
  "group_assignment_ids": []
}
```

### Trainer-scoped client list response

```json
{
  "organizations": [],
  "images": [],
  "trainers": [],
  "users": [],
  "stripe_payment_sources": [],
  "group_assignments": [],
  "clients": [],
  "meta": {
    "page": 1,
    "total_pages": 1,
    "per_page": 50,
    "total_count": 1
  }
}
```

## ClientNote

```json
{
  "id": 7001,
  "client_id": 3200000,
  "trainer_id": 310000,
  "workout_id": null,
  "body": "Example note",
  "color": "default",
  "due": "2026-07-23",
  "created_at": "2026-07-22T00:00:00.000Z",
  "attachments": []
}
```

Envelope:

```json
{
  "notes": []
}
```

## ClientSkeleton

```json
{
  "id": 8001,
  "client_id": 3200000,
  "name": "Example Schedule",
  "plan": "",
  "start_date": "2026-07-01",
  "end_date": "2026-07-31",
  "monday": "",
  "tuesday": "",
  "wednesday": "",
  "thursday": "",
  "friday": "",
  "saturday": "",
  "sunday": "",
  "visible_to_client": true
}
```

Envelope:

```json
{
  "skeletons": []
}
```

The relationship between skeletons, programs, assignments, and generated Workouts is not established.

## Suggested normalized Durability import bundle

This shape was not returned by TrueCoach. It is a proposed staging contract that removes compound-response behavior while retaining source provenance.

```json
{
  "source": {
    "system": "truecoach",
    "organization_external_id": "62000",
    "captured_at": "2026-07-22T00:00:00.000Z"
  },
  "exercises": [
    {
      "external_id": "1001",
      "name": "Squat",
      "description": null,
      "external_video_url": null,
      "attachments": [],
      "tags": {},
      "source_snapshot": {}
    }
  ],
  "programs": [
    {
      "external_id": "2124000",
      "owner_trainer_external_id": "310000",
      "name": "Example Program",
      "description": null,
      "shared_in_source": true,
      "highest_position": 14,
      "workouts": [
        {
          "external_id": "609800001",
          "source_uuid": "00000000-0000-0000-0000-000000000000",
          "position": 1,
          "order": 1,
          "title": "Day 1",
          "rest_day": false,
          "warmup_text": null,
          "cooldown_text": null,
          "groups": [
            {
              "group_kind": "standalone",
              "items": [
                {
                  "external_id": "-1346000001",
                  "position": 1,
                  "exercise_external_id": "1001",
                  "custom_name": "Squat",
                  "raw_prescription": "3 x 8",
                  "source_linked": false,
                  "source_is_circuit": false,
                  "source_snapshot": {}
                }
              ]
            }
          ],
          "source_snapshot": {}
        }
      ],
      "source_snapshot": {}
    }
  ]
}
```

Recommended staging rules:

- Normalize every external ID to a string.
- Use `(source system, object type, external ID)` as identity; do not deduplicate Workouts by UUID.
- Sort WorkoutItems by `position` before reconstructing linked groups.
- Preserve free-form `info` as `raw_prescription` even when structured parsing succeeds.
- Preserve source snapshots for fields that Durability cannot yet represent.
- Resolve and validate all referenced Workout and Exercise IDs before publishing.
- Keep import staging separate from published Program revisions and athlete assignments.
