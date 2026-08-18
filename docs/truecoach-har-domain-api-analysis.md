# TrueCoach HAR Domain Model and API Surface Analysis

## Executive summary

The captures are useful for evaluating a customer-authorized migration. The initial capture contains 218 requests, of which 58 target `app.truecoach.co`; the updated capture contains 157 requests and adds program/workout update plus exercise/media workflows. Focused captures add supersets, an explicit circuit, assignments, deletion, and drag/reordering behavior. The remaining traffic is predominantly telemetry, advertising, consent, configuration, or static health-check traffic and is outside this analysis.

The observed application API is exposed to the web client under `/proxy/api`. That prefix may be a same-origin web proxy rather than the upstream API's canonical base path, so this document records it separately from the resource paths.

The central architectural finding is that responses use compound documents: a primary collection or object is accompanied by side-loaded related objects, while relationships are represented by IDs. For example, a program contains `workout_ids`; the workouts and their items are retrieved separately with a batched `GET /workouts?ids[]=...` request. `GET /programs/{id}` is therefore not a fully expanded program response.

The updated account view exposes 50 programs across seven trainers in one organization, referencing 366 distinct workouts. The earlier browsing session batch-fetched only 36 workouts and 348 associated items; the updated capture adds several created/updated workouts but still does not fetch the full set. The captures prove the extraction route but are not a complete program export by themselves.

Migration appears technically feasible for the captured program content:

1. Load organization, users, trainers, clients, and exercise library.
2. Load programs, retaining source IDs.
3. Resolve each program's `workout_ids` through batched workout requests.
4. Resolve each workout's `workout_item_ids`, using the side-loaded `workout_items` array.
5. Resolve non-null `workout_item.exercise_id` values against the exercise library.
6. Import assignments only after people, programs, and schedules exist.

The largest remaining gaps are the exact program create/duplicate command and write contracts for clients, groups, tags, and warmup/cooldown templates; assignment status/result retrieval; uploaded-file association/download behavior; circuit rounds/rest and referenced-child behavior; and the seven-day UI boundary projection.

## Evidence and scope

- Sources: two successive versions of `app.truecoach.co.har`, captured July 21–22, 2026. The second capture adds multiweek editing and exercise/media creation workflows.
- Additional focused captures: `SuperSet_circuit.har` (50 requests) and `assignment.har` (90 requests), captured July 22, 2026.
- Deletion capture: `deletion.har` (10 requests), containing a clean Program delete workflow.
- Drag/reordering capture: `draggingAroundWorkouts.har` (25 MB), captured July 23, 2026. It proves gap preservation, retained timeline extent, and same-position Workout ordering.
- Initial HAR: 32,102,486 bytes and 218 requests. Updated HAR: 114,412,770 bytes and 157 requests.
- The updated program list contains 50 programs across seven trainers with 366 distinct workout references.
- API base observed by the browser: `https://app.truecoach.co/proxy/api`.
- Authentication secrets, cookies, header values unrelated to the API contract, and personal field values are intentionally omitted.
- HTTP `304` responses in this HAR still include cached response bodies, so their schemas are usable as evidence.
- Warmup and cooldown bodies are base64-encoded in the HAR but decode to JSON.
- Excluded: analytics, Bugsnag, Segment, Mixpanel, Google Analytics, ad pixels, Intercom, Churnkey, ConfigCat, Pusher authorization, health checks, images as network assets, CSS, and JavaScript bundles.
- Messaging, notifications, onboarding, and billing calls are recorded as ancillary endpoints but are not included in the recommended migration scope.
- Operational handling: the updated HAR contains time-limited signed multipart-upload URLs and upload authorization fields. Keep the raw file private; no such values are reproduced here.

### Observed common request headers

The following non-secret headers are consistently visible on domain API requests:

- `Accept: application/json, text/javascript, */*; q=0.01`
- `Role: Trainer`
- `X-Requested-With: XMLHttpRequest`
- `Content-Type: application/json; charset=UTF-8` for JSON mutations
- `Origin` and `Referer` on mutations, as expected for a browser client
- `If-None-Match` on cached GET requests; this is optional cache behavior, not a functional requirement

The HAR does not expose a standalone bearer-token header. Authentication appears to be mediated by the same-origin session/proxy, but the capture does not establish the upstream authentication contract. None of the headers above should be assumed sufficient outside the authorized browser session.

## Endpoint inventory

URL patterns below omit the observed `/proxy/api` prefix.

### Core migration endpoints

| Method | URL pattern | Purpose | Request | Response |
|---|---|---|---|---|
| GET | `/users/{user_id}` | Load the signed-in or selected user and side-loaded role/org data. | Path: `user_id`. No query observed. | `{ user, images[], clients[], trainers[], organizations[] }`. No pagination. |
| GET | `/organizations/{organization_id}` | Load organization metadata and branding image. | Path: `organization_id`. | `{ organization, images[] }`. |
| GET | `/organizations/{organization_id}/trainers` | Load organization trainers with their user and image records. | Path: `organization_id`. | `{ trainers[], users[], images[], organizations[] }`. No pagination observed. |
| GET | `/trainers` | Batch-load trainers and their user/image records. | Query: repeated `ids[]` values. | `{ trainers[], users[], images[] }`. No `meta` observed. |
| GET | `/trainers/{trainer_id}/clients` | List or search a trainer's clients. | Path: `trainer_id`. Query variants: `page`, `per_page`, `sort`, `state`, `demo`, repeated `full_name[]`. | `{ clients[], meta, organizations[]?, images[]?, trainers[]?, users[]?, stripe_payment_sources[]?, group_assignments[]? }`. Side-loaded collections may be omitted when empty/search has no result. |
| GET | `/clients/{client_id}/notes` | Load coach notes for a client. | Path: `client_id`. | `{ notes[] }`. One populated note was captured. |
| GET | `/clients/{client_id}/skeletons` | Load client schedule skeletons/templates. | Path: `client_id`. | `{ skeletons[] }`. One populated skeleton was captured. |
| GET | `/exercises` | Load the exercise library visible to the trainer/organization. | No query observed. | `{ exercises[] }`; 7,688 exercises in this capture. No pagination observed. |
| POST | `/exercises` | Create an organization-owned exercise, including an external video URL and tags. | Body: `{ exercise: ExerciseCreate }`. | `200`; `{ exercise }` with server-assigned `id`, `trainer_id`, `organization_id`, and `default: false`. |
| GET | `/warmups` | Load warmup templates. | No query observed. | `{ warmups[] }`; 9,480 templates in this capture. No pagination observed. |
| GET | `/cooldowns` | Load cooldown templates. | No query observed. | `{ cooldowns[] }`; 8,650 templates in this capture. No pagination observed. |
| GET | `/programs` | List accessible programs. | Optional `page`, `per_page`. Both unpaginated and paginated forms were observed. | `{ programs[], program_tags[], meta? }`. Updated unpaginated response contained 50 programs; page 2 contained 25 with `total_count: 50`. |
| GET | `/programs/{program_id}` | Load program metadata and relationship IDs. | Path: `program_id`. | `{ program, program_tags[] }`. The program contains `workout_ids`; workouts are not expanded. |
| PUT | `/programs/{program_id}` | Update program metadata and timeline extent. | Path: `program_id`. Body: `{ program: ProgramUpdate }`. | `200`; `{ program, program_tags[] }`. |
| DELETE | `/programs/{program_id}` | Delete a program. | Path: `program_id`. No body. | `204`, empty body. Child cascade/detachment behavior is not shown. |
| GET | `/workouts?ids[]={id}...` | Batch-load workouts and their items for one or more programs. | Query: repeated `ids[]`. | `{ workouts[], workout_items[], comments[] }`. One request returned 36 workouts and 348 items. No pagination metadata observed. |
| GET | `/workouts?client_id=...&start_date=...&end_date=...` | Load a client's scheduled workouts for a date window. | Query: `client_id`, `start_date`, `end_date`, `limit`, `order` (observed `due:asc`). | `{ workouts[], meta }`. Five captured windows were empty; `meta` still used standard pagination fields. |
| GET | `/workouts/{workout_id}` | Load one workout and its side-loaded items/comments. | Path: `workout_id`. | `{ workout, workout_items[], comments[] }`. |
| POST | `/workouts` | Create one program workout, optionally with nested workout items. | Body: `{ workout: WorkoutCreate }`. See schema below. | `201`; `{ workout, workout_items[], clients[], comments[], programs[], program_tags[] }`. Created IDs are returned. |
| PUT | `/workouts/{workout_id}` | Replace/update a workout and its nested item collection. | Path: `workout_id`. Body: `{ workout: WorkoutUpdate }`, containing the full workout snapshot and item IDs. | `200`; same compound shape as create. |
| DELETE | `/workouts/{workout_id}` | Delete a workout. | Path: `workout_id`. No body. | `204`, empty body. |
| POST | `/async/program_assignments` | Enqueue assignment of a program to clients, groups, or trainers. | Body: `{ id, client_ids[], group_ids[], trainer_ids[], start_date, start_position, notify_client }`. IDs were strings in the observed request. | `202`; `{ body: "Program has been enqueued for assignment." }`. No assignment object or job ID. |
| GET | `/tags` | List tags, apparently for programs or filtering. | Query: `page`, `per_page`. | `{ tags[], meta }`; empty in this capture, so item schema is unknown. |
| GET | `/groups` | List client groups. | No query observed. | `{ groups[] }`; empty in this capture, so item schema is unknown. |

### Ancillary application endpoints

| Method | URL pattern | Purpose | Observed response / migration relevance |
|---|---|---|---|
| GET | `/v2/conversations` | List conversations. Query: `page`, `per_page`, `sort`. | `{ conversations[], meta }`; empty. Not needed for initial program migration. |
| GET | `/v2/conversations/unread` | Unread conversation count. | `{ unread_count: number }`. |
| GET | `/notifications/unread` | Unread notification count. | `{ unread_count: number }`. |
| GET | `/onboarding_steps` | Load onboarding state. | `{ onboarding_steps[] }`; empty. |
| GET | `/billing_payment_source` | Load billing source. | Returned `404`; no usable contract. Exclude from migration. |

### Observed query semantics

- Pagination uses one-based `page` and integer `per_page`.
- Pagination response metadata is `{ page, total_pages, per_page, total_count }`.
- Sort expressions use `field:direction`, such as `created_at:asc` or `full_name:asc`.
- Multiple IDs use repeated Rails-style array parameters: `ids[]=1&ids[]=2`.
- Client search was observed as repeated `full_name[]` values.
- Client status filtering was observed as `state=active`; `demo=false` is also supported.

## Request schemas

### `POST /workouts`

Top-level body:

| Field | Type | Required in observed request | Notes |
|---|---|---:|---|
| `workout` | object | yes | New workout payload. |

Observed `WorkoutCreate` fields:

| Field | Type / nullable | Notes |
|---|---|---|
| `created_at` | null | Client sends null; server assigns timestamp. |
| `updated_at` | null | Client sends null; server assigns timestamp. |
| `cooldown` | string or null | Free-text/template content. |
| `cooldown_selected_exercises` | array | Empty in all captured creates. |
| `hidden` | boolean | `false` in capture. |
| `new_comment` | string | Empty in capture. |
| `order` | number | Ordering among Workouts sharing one Program timeline position. |
| `position` | number | Absolute relative day/slot across the Program timeline. |
| `program_name` | null | Derived/display field, not supplied. |
| `rest_day` | boolean | Rest-day entries have no workout items. |
| `rest_day_instructions` | string | May be empty. |
| `state` | null | Server returned a string state. |
| `title` | string | Empty for captured rest days. |
| `uuid` | null | Server assigns UUID. |
| `warmup` | string or null | Captured as multiline free text or null. |
| `warmup_selected_exercises` | array | Empty in captured creates. |
| `workout_items_count` | null | Derived field. |
| `client_id` | null or ID | Null for program-template workouts. |
| `program_id` | string ID | Parent program. |
| `note_id` | null or ID | Null in capture. |
| `workout_items` | array of `WorkoutItemCreate` | Nested creation is supported. |

Observed `WorkoutItemCreate` fields:

| Field | Type / nullable | Notes |
|---|---|---|
| `attachments` | array | Empty in captured creates. |
| `created_at` | null | Server assigned. |
| `info` | string | Free-form prescription such as sets/reps; not structured. |
| `is_circuit` | boolean | Marks a circuit item. One capture stores the circuit children as multiline `info` on a custom item with `exercise_id = null`. |
| `linked` | boolean | Forward adjacency marker: true links this item to the next item; a captured two-item superset ended with false. |
| `name` | string | Denormalized display name; supports a custom item when `exercise_id` is null. |
| `position` | number | Item order within workout. |
| `result` | string | Empty in template creates. |
| `selected_exercises` | array | Empty in captured creates; schema/semantics unknown. |
| `state` | string | `pending` in capture. |
| `assessment_id` | null or ID | Null in capture. |
| `exercise_id` | string ID or null | Reference to exercise; null supports free-form items. |
| `workout_id` | null | Parent assigned by server during nested create. |

### `POST /async/program_assignments`

| Field | Type | Notes |
|---|---|---|
| `id` | string ID | Program ID. Field name is generic rather than `program_id`. |
| `client_ids` | array of string IDs | Direct client targets. |
| `group_ids` | array of string IDs | Group targets. Empty in capture. |
| `trainer_ids` | array of string IDs | Trainer targets. Empty in capture. |
| `start_date` | ISO date string | `YYYY-MM-DD`. |
| `start_position` | number | Captured as `1`; likely starting week/position, exact meaning unknown. |
| `notify_client` | boolean | Whether to send client notification. |

The response confirms enqueueing only. It does not supply created assignment IDs, expanded schedules, per-target results, or a polling URL.

The focused assignment capture contains two successful `202` enqueue responses for one client, using different start dates and notification flags. Follow-up program reads still returned an empty `program_assignment_ids` array. Client calendar reads 4–8 seconds after enqueueing queried date windows that included the requested start dates but returned zero workouts. This confirms the calendar-read contract but does not prove whether assignment processing later succeeded, failed silently, or simply needed more time. No job status request or completion event appears in the HAR.

### `PUT /programs/{program_id}`

The observed body is `{ program: ProgramUpdate }` with `name`, nullable `length`, nullable `description`, `sync_enabled`, `shared`, `highest_position`, `can_toggle_sync`, `organization_id`, and `trainer_id`. Ownership IDs were strings in the request. The response is `{ program, program_tags[] }`. This confirms program update; deletion is captured separately, while program creation/duplication request details remain unknown.

### `PUT /workouts/{workout_id}`

The update sends a full workout-shaped object rather than a sparse patch. In addition to create fields it includes server values such as `created_at`, `updated_at`, `uuid`, `state`, `state_event`, and nested workout-item `id` values. The response is the same compound document used by workout creation.

One captured sequence is especially useful: a workout item initially had `exercise_id = null`; after creating a named exercise from a YouTube URL, a subsequent workout PUT retained the item and set its `exercise_id` to the newly returned exercise ID. This proves that free-form items can be reconciled to library exercises after creation without replacing the whole logical item.

### `POST /exercises`

The observed body is `{ exercise: ExerciseCreate }` with `exercise_name`, nullable `description`, `attachments[]`, `url`, nullable `video_partner_name`, nullable `organization_id`, nullable `trainer_id`, and `tags`. Although both ownership IDs were null in the request, the response assigned the current trainer and organization and returned `default: false`.

The YouTube URL was persisted as submitted rather than normalized into a canonical provider/video ID. Durability should validate and normalize external video URLs during import rather than assuming TrueCoach did so.

### Direct video upload workflow

The capture also contains a browser-direct Uploadcare multipart upload for a QuickTime video:

1. A multipart-start request sends an Uploadcare public key, expiring authorization fields, filename, size, MIME type, part size, and store preference.
2. Seven presigned requests upload `video/quicktime` parts directly to S3.
3. A multipart-complete request returns file size, MIME type, readiness/storage flags, and video metadata including format, bitrate, duration, audio, and video properties.

The completed 36.6 MB upload had `is_ready = true` but `is_stored = false`, and the later exercise-create request used an external YouTube URL with `attachments = []`. This proves the picker/upload transport, but not association of an uploaded file with a saved Exercise. It may represent an abandoned selection or temporary upload.

## Response architecture

The API does not use nested expansion consistently. It returns normalized/side-loaded collections:

```mermaid
flowchart LR
  P["Program"] -->|"workout_ids[]"| W["Workout"]
  WR["GET /workouts?ids[]=..."] --> W
  WR --> WI["side-loaded workout_items[]"]
  W -->|"workout_item_ids[]"| WI
  WI -->|"exercise_id?"| E["Exercise"]
  WI -->|"workout_id"| W
```

This is migration-friendly because IDs are stable within the capture, but an importer must retain source-ID maps and should not rely on array order when explicit IDs and position fields exist.

In a single-workout compound response, `workout` is the primary session/container, `workout_items[]` are side-loaded exercise/prescription children, and `programs[]` contains the side-loaded parent. `clients[]` and `comments[]` are additional relationship collections. Consequently, `Program.workout_ids` references complete Workout containers, not blocks; each Workout's `workout_item_ids` resolves the contained items. No explicit block resource appears in this TrueCoach response shape.

The edited-copy response reinforces that this document is operation-scoped, not a full program expansion: its side-loaded Program referenced two workout IDs, but the response expanded only the one Workout being edited. A complete copy must still resolve every `program.workout_ids` entry separately or through the batched workout endpoint.

### Organization visibility and cross-trainer writes

Program visibility is organization-wide for shared programs. One trainer session received 50 programs owned by seven trainers; only six belonged to the signed-in trainer, while all 50 had the same `organization_id` and `shared = true`.

The focused superset capture also proves cross-trainer content editing for shared programs. The signed-in trainer created a new workout under a shared program whose `trainer_id` belonged to another trainer, then successfully updated that workout three times. The API returned `201`/`200`, not an authorization error. This proves that organization trainers can at least add and edit workout content inside another trainer's shared program. It does not prove cross-trainer program-metadata edits or behavior for `shared = false` programs.

No edit-history or audit-log endpoint was observed. Resources expose `created_at` and `updated_at`, but the workout response does not provide an edit-event history or editor attribution.

#### Durability sharing recommendation

TrueCoach's combination of organization-wide discovery and implicit cross-trainer mutation is a collaboration risk. Durability should separate the permissions explicitly:

- Organization trainers may discover, preview, and copy shared templates.
- Only the owner may edit the original by default.
- Cross-trainer editing requires an explicit collaborator grant with a recorded role.
- Copying creates a new owner-scoped program and deep-copies its mutable workout structure.
- Every create, edit, publish, collaborator change, assignment, and archive action records actor, timestamp, target revision, and before/after metadata in an audit log.
- Assigned/published revisions should remain reproducible; editing a reusable template must not silently mutate another coach's program or an athlete's historical prescription.

This keeps the useful shared-library behavior without making every shared template a jointly mutable document.

## Domain model diagram

```mermaid
flowchart TD
  O["Organization"] --> T["Trainer"]
  O --> C["Client"]
  O --> E["Exercise library"]
  O --> P["Program"]
  O --> WA["Warmup templates"]
  O --> CD["Cooldown templates"]
  O --> G["Groups"]

  U["User"] -->|"user_id"| T
  U -->|"user_id"| C
  T --> C
  T --> P
  T --> E
  T --> WA
  T --> CD

  P -->|"workout_ids[]"| W["Workouts"]
  P -->|"program_tag_ids[]"| PT["Program tags"]
  W -->|"workout_item_ids[]"| WI["Workout items"]
  WI -->|"exercise_id?"| E
  WI --> A["Attachments"]

  P --> PA["Program assignments"]
  PA --> C
  PA --> G
  PA --> T
```

## Entity relationship diagram

```mermaid
erDiagram
  ORGANIZATION ||--o{ TRAINER : contains
  ORGANIZATION ||--o{ CLIENT : contains
  ORGANIZATION ||--o{ PROGRAM : owns
  ORGANIZATION ||--o{ EXERCISE : scopes
  ORGANIZATION ||--o{ WARMUP : scopes
  ORGANIZATION ||--o{ COOLDOWN : scopes
  USER ||--o| TRAINER : has_role
  USER ||--o| CLIENT : has_role
  TRAINER ||--o{ CLIENT : coaches
  TRAINER ||--o{ PROGRAM : authors
  TRAINER ||--o{ EXERCISE : authors
  PROGRAM ||--o{ WORKOUT : contains
  WORKOUT ||--o{ WORKOUT_ITEM : contains
  EXERCISE ||--o{ WORKOUT_ITEM : referenced_by
  PROGRAM ||--o{ PROGRAM_ASSIGNMENT : assigned_as
  CLIENT ||--o{ PROGRAM_ASSIGNMENT : receives
  GROUP ||--o{ PROGRAM_ASSIGNMENT : receives
```

`WORKOUT_ITEM.exercise_id` is nullable, so the exercise relationship is optional. A workout can also point directly to a client (`client_id`) or to a program (`program_id`); the captured program-template workouts have `client_id = null`.

## Object catalog

Type notation uses `?` for fields observed as nullable. Arrays were observed even when empty unless otherwise noted.

### Organization

- Identity: `id: number`, `name: string`, `owner_id: number`, `pending_owner_id: number?`
- Branding/routing: `homepage_url: string`, `theme: string`, `text_color: string`, `subdomain: string?`, `image_id: number`, `links: object`
- Address/contact: `address_one: string`, `address_two: string?`, `city: string`, `region: string`, `postal_code: string`, `country: string`, `phone_number: string?`, `country_code: string?`, `local_number: string?`
- Account flags: `active_clients_count: number`, `can_whitelabel: boolean`, `freemium: boolean`, `dismissed_freemium_modal: unknown?`, `stripe_connect_on_billing_platform: boolean`, `stripe_account_id: number`
- Foreign keys: `owner_id -> User`, `pending_owner_id -> User?`, `image_id -> Image`

### User

- Identity: `id: number`, `first_name: string`, `last_name: string`, `email: string?`, `pending_email: string?`
- Profile: `birthday: string?`, `birthday_timestamp: string?`, `gender: string?`, `height: number?`, `weight: number?`, `units: string?`, `location: string?`, `timezone: string`, `timezone_offset: number`, `country: string?`
- Contact: `phone_number: string?`, `country_code: string?`, `local_number: string?`
- Role/media references: `trainer_id: number?`, `client_id: number?`, `image_id: number?`, `has_trainer: boolean`
- Account state: `demo: boolean`, `in_person: boolean`, `is_online: boolean`, `is_mfp_connected: boolean`, `terms_accepted: boolean`, `email_verified_at: string?`, `has_pending_email_verification: boolean`, `has_pending_invite: boolean`, `invite_accepted_at: string?`, `invite_token: string?`
- Foreign keys: role IDs and `image_id`.

### Trainer

- Identity/ownership: `id: number`, `user_id: number`, `organization_id: number`
- Client capacity: `active_clients_count: number`, `active_client_subscription_count: number`, `max_clients: number`, `can_add_clients: boolean`, `clients_trained: string?`
- Access/role: `has_access: boolean`, `super_admin: boolean`, `is_organization_owner: boolean`, `is_organization_pending_owner: boolean`, `client_edit_workout: boolean`, `offline_overridden: boolean`
- Subscription/billing: `current_plan: string`, `subscription_status: string`, `billing_id: string?`, `invoice_ids: array`, `free: boolean`, `in_trial_period: boolean`, `trial_expires_at: string?`, coupon/discount fields (several nullable)
- Preferences/UI: `created_at: timestamp`, `settings: object`, `gated_features: object`, `links: object`, `notify_every: string`, onboarding/tour/update fields
- Foreign keys: `user_id -> User`, `organization_id -> Organization`

### Client

- Identity/ownership: `id: number`, `user_id: number`, `trainer_id: number`, `organization_id: number`, `slug: string`, `client_type: string`
- State: `state: string`, `created_at: timestamp`, `updated_at: timestamp`, `is_transferring: boolean`, `hide_from_feed: boolean`, `is_delinquent: unknown?`
- Coaching profile: `goals: string`, `limitations: string`, `equipment: string`, `equipment_attachments: array`, `settings: object`, `links: object`
- Scheduling/performance: `due: string`, `due_date_locked: boolean`, `completed_workouts_count: number`, `missed_sessions_count: number`, compliance rates for 7/30/90 days as strings
- Billing: `current_plan: string`, `has_payment_method: boolean`, `stripe_payment_source_id: number?`, `perks_available: boolean`
- Group references: `group_assignment_ids: number[]`
- Foreign keys: `user_id -> User`, `trainer_id -> Trainer`, `organization_id -> Organization`, optional payment source, group assignments.

### Image

- `id: number`
- `image_url: string`
- `mime_type: string?`
- `file_size: number?`
- `uploaded_by_id: number?`
- `parent: object` (polymorphic parent metadata; nested schema was not required by observed migration flow)

### Exercise

- `id: number`
- `exercise_name: string`
- `description: string?`
- `attachments: Attachment[]`
- `trainer_id: number?`
- `organization_id: number?`
- `tags: ExerciseTagSet`
- `url: string?`
- `video_partner_name: string?`
- `default: boolean`
- Foreign keys: optional trainer and organization.

The capture contains 7,688 visible exercises: 3,770 default/global records with both owner IDs null and 3,918 organization-scoped records. All 82 distinct non-null exercise IDs used by the captured program workouts resolve in this library.

Media coverage is mostly by external reference rather than bundled binary data: 7,624 exercises have a non-null `url` (5,401 `youtu.be`, 1,478 `youtube.com`, and 745 `vimeo.com` URLs). Sixty-four exercises have one direct attachment descriptor, all pointing at an S3 host. The capture does not show those attachment downloads or establish whether URLs are permanent, authorized for copying, or merely playable links. A customer-authorized migration therefore needs a separate media-resolution and rights/provenance step.

### ExerciseTagSet

An object whose observed optional keys are:

- `equipment: string[]`
- `level: string[]`
- `pattern: string[]`
- `plane: string[]`
- `primary_muscles: string[]`
- `secondary_muscles: string[]`
- `type: string[]`

Keys are not present uniformly on every exercise; treat absent keys as empty/unknown rather than requiring all seven.

### Attachment

Exercise attachment objects have:

- `attachmentUrl: string`
- `name: string`
- `size: number`
- `type: string`

Workout-item attachments were empty in the captured data, so compatibility with this shape is plausible but unproven.

### Program

- `id: number`
- `name: string`
- `description: string?`
- `trainer_id: number`
- `organization_id: number`
- `shared: boolean`
- `sync_enabled: boolean`
- `can_toggle_sync: boolean`
- `created_at: timestamp`
- `updated_at: timestamp`
- `highest_position: number`
- `length: number?` (only null observed)
- `workout_ids: number[]`
- `program_assignment_ids: number[]`
- `program_tag_ids: number[]`
- Foreign keys: trainer, organization, workouts, assignments, tags.

The updated multiweek workflow strongly indicates a flat program timeline rather than an explicit source Week object. Created or edited workouts used positions from 3 through 17, `program.highest_position` was updated to 17, and every captured workout had `order = 1`. The best current interpretation is:

- `position`: absolute program day/slot index across the full timeline.
- `order`: workout ordering within a shared position/day.
- `highest_position`: retained timeline extent. It grows when a Workout moves farther right and does not necessarily shrink when Workouts move left.

The drag capture conclusively placed two Workouts at `position = 4` with `order = 1` and `order = 2`. It also preserved empty gaps while Workouts moved across positions 1–6. Durability week/day values should be derived from the timeline convention while retaining the original source position; a direct Week 1 → Week 2 drag remains useful to verify the seven-column UI boundary.

### Program duplication behavior

A separately observed duplicate action returned a new Program with:

- A fresh program ID and fresh `created_at`/`updated_at` timestamps.
- The source-style name suffixed with `(Copy)`.
- Ownership assigned to the duplicating trainer and current organization.
- `length = 2` and `highest_position = 2`.
- Two new `workout_ids`, distinct from the source workout ID shown in the related response.

An edited-copy response closes the next level: the copied Workout contains fresh WorkoutItem IDs, distinct from the source item IDs. Duplication therefore deep-copies Program → Workout → WorkoutItem rows. The request method and endpoint were not included in the pasted response, so the exact duplicate command is still unknown.

The copied sample's items all had `exercise_id = null`, so it does not directly prove how referenced library exercises behave. The expected and safest model is to deep-copy the WorkoutItem prescription rows while retaining references to shared Exercise records; a source/copy pair with non-null exercise IDs would confirm it.

The copied Workout retained the exact same `uuid` as its source despite receiving a new numeric Workout ID. Therefore `uuid` is not globally unique across program copies and must not be used alone for import identity or deduplication. Use the source resource ID, scoped by source system/object type, as the external identity.

The initial duplicate response returned `length = 2`, while a later side-loaded representation of the same Program returned `length = null`; both returned `highest_position = 2`. `length` is therefore serializer/context-dependent or inconsistently persisted. Importers should preserve it as optional and derive occupied extent from workout positions and `highest_position` when necessary.

Editing the copied Workout advanced `workout.updated_at` but did not advance the side-loaded parent Program's `updated_at`, which remained at the duplication timestamp. Incremental synchronization cannot rely solely on `program.updated_at`; it must inspect child resources or re-resolve the program graph.

The copied Program was subsequently deleted with `DELETE /programs/{id}`, returning `204 No Content`. The HAR contains no follow-up child reads, so it does not establish whether cloned Workouts and WorkoutItems are cascade-deleted, soft-deleted, or detached.

### ProgramTag / Tag

Only empty `program_tags[]` and `tags[]` collections were captured. Program references tags through `program_tag_ids`, but field types and whether `Tag` and `ProgramTag` are the same resource are not established.

### Workout

- `id: number`
- `uuid: string`
- `program_id: number`
- `client_id: number?`
- `title: string`
- `short_description: string`
- `state: string`
- `created_at: timestamp`
- `updated_at: timestamp`
- `due: timestamp/date?` (only null observed)
- `order: number`
- `position: number`
- `rest_day: boolean`
- `rest_day_instructions: string`
- `warmup: string?`
- `warmup_selected_exercises: array`
- `cooldown: string?`
- `cooldown_selected_exercises: array`
- `program_name: string?`
- `hidden: boolean`
- `edit_client_workout: boolean`
- `note_id: number?`
- `comment_ids: number[]`
- `workout_item_ids: number[]`
- Foreign keys: program, optional client/note, comments, items.

`short_description` is a generated HTML presentation derived from the ordered items and link groups, not the canonical structure. In the edited-copy response, a standalone first item rendered as `A)`, followed by three linked pairs rendered as `B1/B2`, `C1/C2`, and `D1/D2`. The authoritative import data remains each item's `position`, `linked`, `name`, and `info`; Durability should generate its own display summary rather than treating this HTML as the prescription model.

### WorkoutItem

- `id: number`
- `workout_id: number`
- `exercise_id: number?`
- `assessment_id: number?`
- `name: string`
- `info: string`
- `position: number`
- `state: string`
- `result: string`
- `created_at: timestamp`
- `attachments: array`
- `selected_exercises: array`
- `is_circuit: boolean`
- `linked: boolean`
- `request_video: boolean`
- Foreign keys: workout, optional exercise and assessment.

`name` is denormalized and retained even when `exercise_id` is present. At least one captured create used `exercise_id = null` with a custom name, so an importer must preserve both fields and allow free-form workout items.

The updated capture proves that collection order is not presentation order: one workout request and response carried item positions as `5, 7, 3, 6, 2, 4, 8, 1`. Consumers must sort by each item's explicit `position` and join through IDs; they must not trust JSON array order.

The focused superset capture strongly establishes `linked` as a forward adjacency marker. A two-item superset was stored as first item `linked = true`, final item `linked = false`; after another item was reordered ahead of the pair, those flags stayed on the same two logical items and the pair remained adjacent by explicit position. The likely general rule is that every non-final member of a linked chain is true and the final member is false.

Potential reconstruction algorithm:

1. Sort all WorkoutItems by numeric `position`.
2. Start a group with the current item.
3. While the current item has `linked = true`, advance and append the next positioned item to the same group.
4. The first appended item with `linked = false` closes the group.
5. A one-item group is standalone; a group of two or more items is a linked set whose precise product label may require additional source context.

A later three-item response confirms the general chain encoding: positions 1 and 2 had `linked = true`, while position 3 had `linked = false`. All three still had `is_circuit = false`. Structurally, arbitrary-length linked groups are reconstructable; the payload alone does not say whether the UI labels a given chain as a superset or circuit.

An earlier attempted three-item circuit did not produce group data at all. A later successful circuit capture did: one custom WorkoutItem had `is_circuit = true`, `linked = false`, `exercise_id = null`, and multiline `info = "5 Pushups\n10 Pullups\n10 XYZ"`. This proves circuit identity and raw embedded children, but not rounds, rest, or separately referenced child-Exercise semantics.

New workout-item IDs were returned as negative JSON numbers, then sent back by the web client as string IDs on PUT. Source IDs must be treated as opaque identifiers and normalized to strings; an importer must not reject negative IDs or assume a single JSON numeric type.

### Warmup and Cooldown

Both template objects have:

- `id: number`
- `name: string`
- `description: string`
- `organization_id: number`
- `trainer_id: number`
- `selected_exercises: array`

All captured warmups and cooldowns were organization-scoped, spanning ten trainer IDs. This looks like an organization-visible aggregate library, not just the current trainer's private records.

Warmup `selected_exercises` elements contain `id: string|number|null` and `name: string`. Most IDs are strings and only a tiny fraction match canonical exercise IDs; they should initially be treated as embedded template-step identifiers, not reliable `Exercise` foreign keys. Cooldown `selected_exercises` arrays were empty in the capture.

### Group and GroupAssignment

- `/groups` returned an empty `groups[]` array.
- Client list responses side-load `group_assignments[]`, also empty, while each client has `group_assignment_ids[]`.
- No item fields or CRUD contracts were captured.

### ProgramAssignment

- Programs expose `program_assignment_ids[]`.
- The only write is the asynchronous assignment command described above.
- No assignment object, list/detail endpoint, completion event, or error/result schema was observed.

### ClientNote

- `id: number`
- `client_id: number`
- `trainer_id: number`
- `workout_id: number?`
- `body: string`
- `color: string`
- `due: timestamp/date string`
- `created_at: timestamp`
- `attachments: array`

### ClientSkeleton

The client page returned one schedule skeleton with:

- `id: number`
- `client_id: number`
- `name: string`
- `plan: string`
- `start_date: date string`
- `end_date: date string`
- `monday` through `sunday: string`
- `visible_to_client: boolean`

The relationship between skeletons, assigned programs, and generated workouts is not established. The skeleton existed before/alongside the captured assignment attempt and should not be assumed to be the resulting assignment.

### Comment, Conversation, OnboardingStep, PaymentSource

Only empty collections, counters, or a `404` were captured. Their object schemas cannot be inferred from this HAR and they are not required for the proposed first migration phase.

## CRUD matrix

`✓` means observed in this HAR, not merely hypothesized.

| Resource | GET | POST | PUT/PATCH | DELETE | Notes |
|---|:---:|:---:|:---:|:---:|---|
| User | ✓ | — | — | — | Detail only. |
| Organization | ✓ | — | — | — | Detail and trainers subresource. |
| Trainer | ✓ | — | — | — | Batch/list forms. |
| Client | ✓ | — | — | — | Trainer-scoped list/search. |
| Exercise | ✓ | ✓ | — | — | List and create with external URL; no edit/delete captured. |
| Warmup | ✓ | — | — | — | List only. |
| Cooldown | ✓ | — | — | — | List only. |
| Program | ✓ | — | ✓ PUT | ✓ | List/detail, metadata update, and delete. Duplication creates a new Program, but its request endpoint is not captured. |
| Workout | ✓ | ✓ | ✓ PUT | ✓ | Create/update carry nested item arrays. |
| WorkoutItem | ✓ | ✓ via workout | ✓ via workout | — | Read side-loaded; nested create/update. |
| Tag / ProgramTag | ✓ | — | — | — | Empty lists. |
| Group / GroupAssignment | ✓ | — | — | — | Empty lists. |
| ProgramAssignment | — | ✓ async | — | — | Enqueue only; no resulting object. |
| ClientNote | ✓ | — | — | — | Populated trainer/client note list. |
| ClientSkeleton | ✓ | — | — | — | Populated schedule-template list. |
| Conversation | ✓ | — | — | — | Empty list. |
| Comment | ✓ side-loaded | — | — | — | Empty in captured workout responses. |

No PATCH request appears in either capture. The updated capture adds full-object PUT contracts for programs and workouts.

## Import feasibility by object

| Object | Reconstructable from this HAR? | Self-contained? | References | Expected import calls / phases |
|---|---|---|---|---|
| Organization | Yes | Mostly | Owner user, image | One read; one destination upsert. |
| User | Yes for profile fields | No | Image and trainer/client roles | Load before trainer/client. |
| Trainer | Yes | No | User, organization | User and org first. |
| Client | Yes | No | User, trainer, org, groups | Several source reads because clients are trainer-scoped and paginated. |
| Exercise | Yes, including metadata and attachment descriptors | Mostly | Optional trainer/org; external media URL | One large source read; media may require separate authorized download. |
| Warmup/Cooldown | Yes as text templates | Mostly | Org/trainer; embedded steps | One list call each; do not force selected-step IDs into exercise FKs. |
| Program | Yes for metadata and relationship IDs | No | Trainer, org, workouts, tags, assignments | List/detail plus workout batch calls. |
| Workout | Yes | No | Program/client/items/comments | Batch read; destination parent program first. |
| WorkoutItem | Yes | No | Workout, optional exercise/assessment | Side-loaded with workout; resolve exercise map. |
| Tag / ProgramTag | No meaningful sample | Unknown | Program | Need populated capture. |
| Group / GroupAssignment | No meaningful sample | Unknown | Client, assignments | Need populated capture. |
| ProgramAssignment | Command is known; resulting object is not | No | Program and targets | Must be imported last; may need follow-up/status calls. |
| ClientNote | Yes for captured fields | No | Client, trainer, optional workout | Optional later migration phase. |
| ClientSkeleton | Yes for captured fields; semantics incomplete | No | Client and schedule dates | Do not map to programs until its relationship to assignments is understood. |
| Comments/conversations | No populated sample | No | Users/workouts | Defer from initial migration. |

### Feasibility conclusion

The object graph for program templates is reconstructable. It is not a single-call export: program metadata, workouts/items, exercises, and people are separate resources. Multiple calls and a source-ID mapping layer are required. The capture is strong enough to build a read-side migration proof of concept, but not strong enough to promise lossless write-back to TrueCoach or complete migration of groups, tags, assignments, history/results, messages, or media binaries.

## Import dependency graph

```mermaid
flowchart TD
  O["1. Organization"] --> U["2. Users"]
  O --> T["3. Trainers"]
  U --> T
  O --> C["4. Clients"]
  U --> C
  T --> C

  O --> E["5. Exercises + attachment metadata"]
  T --> E
  O --> R["6. Warmup/cooldown templates"]
  T --> R

  O --> P["7. Programs"]
  T --> P
  P --> W["8. Workouts"]
  W --> WI["9. Workout items"]
  E --> WI

  P --> A["10. Program assignments"]
  C --> A
  G["Groups"] --> A
```

Recommended source extraction order:

1. Organization and organization trainers.
2. Trainer-associated users and paginated clients, deduplicated by source ID.
3. Exercises, then optional media download/normalization.
4. Warmup and cooldown templates.
5. Paginated programs.
6. Batched workouts from the union of all `program.workout_ids`.
7. Side-loaded workout items and relationship integrity checks.
8. Tags and groups when populated captures/contracts become available.
9. Assignments only after every target and program has a destination ID.

## Suggested canonical import model for Durability

The source model should first be normalized into a vendor-neutral staging model. Preserve every TrueCoach ID as an external identifier rather than using it as a Durability primary key.

| Canonical entity | Important canonical fields | TrueCoach source | Suggested Durability target |
|---|---|---|---|
| `ExternalOrganization` | source system, source ID, name, branding, contact | Organization | `organizations` plus import mapping metadata |
| `ExternalPerson` | source user ID, name, email/contact/profile | User | `profiles` |
| `CoachMembership` | person, organization, source trainer ID, role/preferences | Trainer | `organization_members` and coach-specific metadata |
| `AthleteMembership` | person, organization, source client ID, coach, state, goals, limitations, equipment | Client | `profiles`, organization membership/scoping, and athlete metadata |
| `MovementDefinition` | source exercise ID, name, description, URL, tags, ownership | Exercise | `movements` + `movement_content` |
| `MediaAssetDescriptor` | source URL, name, MIME/type, bytes, checksum/status | Attachment/Image | media storage plus `movement_content`; download as separate phase |
| `RoutineTemplate` | kind (`warmup`/`cooldown`), source ID, name, description, embedded steps | Warmup/Cooldown | reusable block/template model if supported; otherwise preserved staging JSON/text |
| `ProgramTemplate` | source program ID, name, description, coach/org, sharing/sync metadata | Program | `programs` |
| `ProgramPeriod` | derived week ordinal, source-position range, derivation rule | Derived from seven-day windows over `workout.position` | `program_weeks`; TrueCoach exposes no explicit Week object, so retain the derivation provenance |
| `WorkoutTemplate` | source workout ID, absolute source position, within-position order, derived week/day, title, rest-day state, warmup/cooldown | Workout | `program_workouts` |
| `WorkoutBlock` | kind, order, grouping semantics | Derived from workout items | `program_workout_blocks` / `movement_blocks` |
| `WorkoutMovement` | source item ID, movement ref?, custom name, prescription text, position, result/video flags | WorkoutItem | `movement_block_items` or program block item equivalent |
| `ProgramEnrollment` | source assignment ID?, athlete/group, start date/position, notification intent | ProgramAssignment command | `user_programs` |

### Canonical modeling rules

- Maintain an `external_id_map` keyed by `(source_system, object_type, source_id)` for idempotency and referential resolution.
- Do not use TrueCoach Workout `uuid` as a unique import key; duplication can preserve the same UUID across distinct Workout IDs.
- Do not use `program.updated_at` alone for incremental synchronization; child Workout edits may not touch the parent timestamp.
- Store source snapshots or a provenance JSON document for fields Durability cannot yet represent losslessly.
- Preserve both `WorkoutItem.name` and optional `exercise_id`; do not discard custom items.
- Preserve `info` as raw prescription text. Do not parse it into sets/reps without a separate, reversible normalization process.
- Preserve `position` as the absolute source timeline slot and `order` as a separate within-slot ordinal. Derive Durability week/day only through an explicit calendar rule; do not reinterpret the pair as source week/day.
- Reconstruct linked-set chains by sorting items by `position`, beginning a chain where `linked = true`, and continuing through adjacent true items until the first false item, which closes the group. Map a captured `is_circuit = true` custom item to a circuit group while preserving its multiline `info`; preserve `selected_exercises` as uninterpreted source data.
- Treat warmup `selected_exercises[].id` as an embedded step ID unless it resolves unambiguously to a canonical exercise and the API behavior confirms that relationship.
- Separate metadata import from media transfer. Attachment URLs may expire or require an authenticated download context.
- Keep assignment creation last and record enqueue status independently from completed import status.

## Fit against Durability's existing hierarchy

The observed TrueCoach graph maps naturally at the coarse structural levels:

| TrueCoach | Durability hierarchy | Fit |
|---|---|---|
| `Program` | `programs` | Strong for name/description and parent identity; Durability still needs coach/org ownership, source provenance, revision state, and import status. |
| Derived seven-day windows of `Workout.position` | `program_weeks.week_index/order_index` | Natural projection, but TrueCoach exposes no explicit Week object in these captures. Preserve source position and verify the calendar convention. |
| `Workout.position` + `order` | `program_workouts.day_index/order_in_week` | Evidence now suggests absolute program day/slot plus within-slot order, not source week plus day. |
| `Workout` | `program_workouts` | Strong for title/description and ordering. Rest-day, hidden, warmup/cooldown text, and source state need explicit representation or provenance. |
| Grouped workout content | `program_workout_blocks -> movement_blocks` | Linked-set chains can be reconstructed from position-sorted `linked` flags. A captured `is_circuit = true` custom item establishes a raw circuit group; rounds/rest and referenced child Exercises remain unknown. |
| `WorkoutItem` | `movement_block_items` | Partial. Durability has sets, reps, duration, rest, and weight, while TrueCoach exposes the captured prescription primarily as free-form `info`, plus grouping booleans. Durability needs raw-text fallback and richer prescription/grouping fields to avoid loss. |
| `Exercise` | `movements -> movement_content` | Strong for identity, name, description, tags, URL, and attachment metadata. Deduplication and global-versus-organization ownership need policy. |
| Async assignment | `user_programs -> user_workouts -> user_workout_movements` | Strong conceptual match, but TrueCoach's resulting assignment/schedule objects were not captured. Durability's existing instance generation and snapshot behavior must be reconciled with editable/published template semantics. |

Durability's documented hierarchy is therefore a good destination skeleton, not a lossless destination schema yet. The narrowest point is `movement_block_items`: its typed `sets`, `reps`, `duration_seconds`, `rest_seconds`, and `weight_kg` cannot faithfully represent arbitrary TrueCoach `info`, percentage loads, RPE prescriptions, tempo, per-side rules, progression, or uncertain superset/circuit boundaries without extensions. The documented schema is also explicitly stale, so these mappings must be checked against the live database before migrations are designed.

### Structured ETL versus manual work

This is a mixed case weighted toward structured ETL:

- Structured: organizations, people, programs, workout IDs, workout/item ordering, exercise foreign keys, names/descriptions, ownership IDs, tags, video links, and attachment metadata are machine-readable and cross-reference cleanly. All 82 exercise IDs used by the fetched workouts resolve in the exercise library.
- Transform-heavy: program/workout hierarchy must be assembled across paginated and batched calls; external IDs must be mapped; global/default exercises must be separated from customer-owned content; and external videos need normalization/provenance.
- Review/manual: ambiguous prescription segments, custom items with null `exercise_id`, parsed circuit-child matching, exercise deduplication, and media that cannot be copied automatically need a staging/review workflow. Arbitrary-length linked groups and explicit raw circuit items are structurally recoverable.

It should not require coaches to rebuild years of programs by hand. It also should not be implemented as a blind one-click database copy. The right product shape is deterministic extraction and normalization followed by focused human review of ambiguous mappings and rights-sensitive media.

## Exact reconstruction call sequence

For a complete customer-authorized extraction, the observed API implies this sequence:

1. `GET /organizations/{organization_id}` and `GET /organizations/{organization_id}/trainers` to establish organization, trainer, user, and image identity maps.
2. For every relevant trainer, paginate `GET /trainers/{trainer_id}/clients?page=N&per_page=M&state=active` (and intentionally repeat for inactive/archived states if in scope). Deduplicate side-loaded users/clients by source ID.
3. Paginate `GET /programs?page=N&per_page=M` until `meta.page == meta.total_pages`. Retain `program.workout_ids` and `program_tag_ids`. Do not assume unpaginated behavior is stable.
4. Take the union of all `workout_ids` and call `GET /workouts?ids[]=...` in tested batches. Join `workouts[]` to programs by `program_id`/source ID and `workout_items[]` to workouts by `workout_id` plus `workout_item_ids`.
5. `GET /exercises` once per authorized organization/session. Resolve every non-null `workout_item.exercise_id`; preserve custom items whose ID is null. Apply an explicit ownership rule before importing the 3,770 default/global exercises versus 3,918 organization-scoped exercises.
6. `GET /warmups` and `GET /cooldowns` if reusable routines or source text are in scope. Preserve selected steps as embedded data because their IDs generally do not resolve to Exercise IDs.
7. Media phase: read each exercise's `url` and `attachments[]`. For YouTube/Vimeo URLs, preserve the source URL and decide whether Durability embeds, links, or obtains an authorized source file. For S3 attachment URLs, perform a separately authorized download, record source URL/size/type/checksum, upload to Supabase Storage, and write the destination content reference. The HAR does not prove that download contract.
8. Run relationship/count validation before publish: every program workout reference resolved, every workout item reference resolved, item positions preserved, and every non-null exercise reference resolved or explicitly quarantined.
9. Only after destination programs, people, and schedules exist, create destination assignments. The observed TrueCoach async assignment endpoint is not needed to export data and does not expose enough result state to serve as an assignment export.

## Risks, assumptions, and evidence that would change the design

### Facts supported by the capture

- Programs reference workouts by `workout_ids`.
- Workouts reference side-loaded items by `workout_item_ids`.
- Workout items reference exercises optionally by `exercise_id`.
- Program workouts can be created with nested items in one request.
- Rest days are represented as workouts with `rest_day = true` and no items.
- Program assignment is asynchronous and can target clients, groups, and trainers.
- Programs and clients support pagination; workouts and trainers support repeated-ID batching.
- Custom workout items without an exercise reference are supported.
- Supersets use a forward `linked` chain over explicit item positions; the final group member has `linked = false`.
- WorkoutItem response-array order is not presentation order; numeric `position` is authoritative.
- Program duplication deep-copies Program, Workout, and WorkoutItem rows, assigning new resource IDs at each of those levels.
- A copied Workout can retain its source `uuid`; source system, object type, and source resource ID must define import identity.
- Child Workout edits do not necessarily advance `program.updated_at`.
- Program deletion uses `DELETE /programs/{program_id}` with an empty `204` response; child cascade behavior remains unobserved.
- Organization-visible shared programs allow at least some cross-trainer child-workout creation and editing.
- Client calendar reads use `client_id`, start/end date windows, a limit, and due-date ordering, returning `{ workouts, meta }`.
- Workout `position` is an absolute relative timeline slot; `order` is within-slot ordering. Empty position gaps are preserved.
- `highest_position` is retained timeline extent and may exceed the maximum currently occupied Workout position.
- An explicit circuit may be one custom `is_circuit = true` WorkoutItem with multiline raw child instructions.

### Inferences requiring confirmation

- The UI likely derives seven-day Week/Day labels from absolute `workout.position`; the current drag evidence covers positions 1–6 but not the 7 → 8 boundary.
- Circuit rounds, rest, and any representation using separately referenced child Exercises remain unknown.
- Organization-scoped exercise/warmup/cooldown lists likely aggregate content owned by multiple trainers within the organization.
- The same-origin proxy likely carries session authentication upstream.

A Week 1 → Week 2 drag would confirm the seven-column projection. A richer circuit would establish rounds/rest and referenced-child semantics. A completed assignment followed through the resulting client schedule would establish the assignment materialization model.

## Remaining questions and requested HAR captures

Priority 1 — required for a trustworthy program migration:

1. Capture the network request for creating or duplicating a program. Program update and deletion are now known, but the create/duplicate command is not.
2. Drag a Workout across the Week 1 → Week 2 boundary to confirm the seven-column label projection.
3. Capture assignment with a non-default `start_position` to connect assignment offset to the flat program timeline.
4. Capture a circuit with explicit rounds/rest or referenced child Exercises; the raw multiline circuit form is now understood.
5. Follow an async program assignment for at least 30–60 seconds, refresh the client calendar, and capture any resulting workouts, polling, push event, or assignment record.
6. Capture a client-assigned workout and completion/result history; current workouts are program templates with `client_id = null` and `due = null`.

Priority 2 — required for broader content fidelity:

7. Save an exercise with a locally uploaded video/attachment, rather than switching to a YouTube link, so the Uploadcare result is actually associated with the exercise; then reopen it and capture playback/download.
8. Capture populated program tags and tag assignment/removal.
9. Capture a populated group, group membership, and group program assignment.
10. Create/edit warmup and cooldown templates, especially with selected exercises.
11. Capture comments, notes, assessments, requested videos, and a non-empty workout-item result if those are in migration scope.

Priority 3 — operational completeness:

12. Determine rate limits, maximum `ids[]` batch size, pagination maximum, and retry/error schemas.
13. Capture validation errors for invalid workout creation and assignment targets.
14. Determine whether Program deletion cascades, soft-deletes, or detaches child Workouts/WorkoutItems, and whether deleted/archived programs, inactive clients, and historical assignments require separate filters/endpoints.
15. Confirm the supported customer-authorized export/authentication mechanism rather than assuming the browser proxy is an integration API.

## Bottom line

This HAR is enough to establish that program-template migration is primarily an object-model mapping and dependency-order problem. The read model is rich and internally referential. A robust importer can reconstruct organizations, trainers, clients, exercises, programs, workouts, and workout items, provided it performs multiple calls and retains source-ID mappings.

It is not yet enough to guarantee a lossless end-to-end migration. Template hierarchy, relative placement, within-day ordering, supersets, and the raw multiline circuit form are now understood. Remaining blockers are incomplete assignment lifecycle data, richer circuit execution semantics, no captured association of an uploaded file to an exercise, and absent populated examples for tags, groups, and workout history.
