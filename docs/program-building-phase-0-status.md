# Program Building & Distribution — Phase 0 Evidence Status

## Purpose and scope

This document records the evidence-backed Phase 0 status for the Program Building & Distribution project. It converts the TrueCoach HAR investigation into design decisions, an initial content inventory, a canonical import proposal, and a gate checklist.

It does not approve implementation, claim a public TrueCoach API, duplicate the completed live Durability schema verification, or expand the project into write-back synchronization with TrueCoach. The detailed endpoint and object evidence remains in [TrueCoach HAR Domain Model and API Surface Analysis](./truecoach-har-domain-api-analysis.md).

Related evidence:

- [Live Durability schema verification](./program-building-live-schema-verification.md)
- [Prescription model evidence set](./prescription-model-evidence.md)

Status vocabulary:

- **Proven** — directly supported by captured request/response evidence.
- **Design-ready** — enough evidence exists to define the Durability-side contract, with validation still required during implementation.
- **Open** — additional source evidence or a product/schema decision is required.

## Executive assessment

Customer-authorized TrueCoach program migration is technically feasible as a structured read-side ETL pipeline. The source graph is reconstructable through stable resource references:

```mermaid
flowchart LR
  P["TrueCoach Program"] -->|"workout_ids"| W["Workout containers"]
  W -->|"workout_item_ids"| I["WorkoutItem prescriptions"]
  I -->|"optional exercise_id"| E["Exercise definitions + media descriptors"]
  P --> N["Canonical staging document"]
  W --> N
  I --> N
  E --> N
  N --> R["Human review of ambiguity"]
  R --> D["Published Durability revision"]
```

The project is a mixed case weighted toward deterministic ETL, not manual reconstruction. Manual review should focus on ambiguous prescriptions, exercise deduplication, custom items, circuit labels, and rights-sensitive media. Durability's existing program hierarchy is a suitable destination skeleton, but its live schema and richer prescription/versioning requirements must be resolved before pilot imports.

## Initial TrueCoach content inventory

These counts describe the captured authorized account view, not a completed export:

| Content | Evidence-backed count/status | Qualification |
|---|---:|---|
| Programs | 50 | Across seven trainers in one organization. |
| Distinct referenced workouts | 366 | Must be resolved through batched workout reads; the HAR did not fetch the complete set. |
| Visible exercises | 7,688 | 3,918 organization-scoped and 3,770 default/global. |
| External exercise video URLs | 7,624 | YouTube/Vimeo references; normalization and reuse rights remain separate concerns. |
| Direct attachment descriptors | 64 | Binary download permanence, authorization, and ownership remain open. |
| Trainers represented | 7 | Shared program visibility spans trainers. |
| Warmup templates | 9,480 | Organization-visible aggregate; embedded step IDs are not proven Exercise foreign keys. |
| Cooldown templates | 8,650 | Organization-visible aggregate. |

Still required for Tim's migration inventory:

- Identify which of the 50 programs and 3,918 organization-scoped exercises belong in Tim's migration scope.
- Resolve all 366 referenced workouts and validate item/reference counts.
- Compare organization-scoped exercises against Durability's live movement library.
- Record which media may be linked, copied, or must be replaced based on provenance and rights.
- Inventory inactive/deleted programs, inactive clients, populated groups/tags, assignments, and completion history if they are in scope.

## Proven source dependency and ordering model

The read-side extraction contract is sufficiently proven for a structured proof of concept:

1. Load organization and trainers.
2. Load and deduplicate trainer-associated users and paginated clients if athlete migration is in scope.
3. Load the visible exercise library and media descriptors.
4. Load optional warmup and cooldown libraries.
5. Paginate programs and retain each `workout_ids` collection.
6. Union all workout IDs and resolve them through tested batched workout reads.
7. Join side-loaded WorkoutItems by source IDs and explicit parent references.
8. Sort items by numeric `position`; never trust JSON response-array order.
9. Resolve non-null `exercise_id` references and preserve custom items whose reference is null.
10. Validate counts and relationships before allowing review or publication.

TrueCoach exposes a flat program timeline rather than explicit Week resources. The canonical importer must preserve `workout.position` as the absolute source slot and `workout.order` separately. Durability weeks and days are derived projections, not source facts. Same-slot multi-workout evidence is still required before treating `order` as conclusively proven.

## Canonical import proposal

Every import begins as a vendor-neutral, versioned staging document. Nothing writes directly into published program tables before validation and review.

### Import envelope

| Field | Purpose |
|---|---|
| `import_id` | Stable Durability import-session identity. |
| `source_system` | `truecoach`, `spreadsheet`, or another supported source. |
| `source_account` | Authorized source organization/account reference without credentials. |
| `captured_at` | Extraction timestamp. |
| `format_version` | Canonical document version. |
| `source_manifest` | Counts, pages/batches, hashes, and extraction completeness. |
| `validation_issues` | Structured warnings/errors with source-object references. |
| `publish_status` | Staged, needs review, ready, published, or failed. |

### Canonical entities and required provenance

| Entity | Required source/provenance fields | Important normalized content |
|---|---|---|
| `ExternalOrganization` | source system + source organization ID | Name and organization metadata. |
| `CoachMembership` | source trainer and user IDs | Organization, coach identity, ownership attribution. |
| `MovementDefinition` | source exercise ID, owner scope, raw snapshot | Name, description, tags, normalized external video reference, attachment descriptors. |
| `ProgramTemplate` | source program ID, owner, raw snapshot | Name, description, sharing metadata, timeline extent. |
| `WorkoutTemplate` | source workout ID, raw snapshot | Absolute source position, separate order, derived week/day, title, rest-day state, warmup/cooldown. |
| `WorkoutGroup` | derived group ID and derivation evidence | Standalone or linked group; source circuit label remains nullable/unknown. |
| `WorkoutMovement` | source item ID, raw snapshot | Explicit position, optional movement reference, custom name, raw prescription, structured fields when confidently parsed. |
| `MediaAssetDescriptor` | source URL/type/size and acquisition status | Normalized provider ID or staged binary destination plus checksum/provenance. |
| `ProgramEnrollment` | source assignment reference when available | Athlete/group target, start date/position, notification intent, materialization state. |

### Canonical rules now supported by evidence

- Key external identity by `(source_system, object_type, source_id)` and normalize source IDs to opaque strings.
- Never use Workout `uuid` as a unique key; duplicated workouts can retain the same UUID.
- Never use only `program.updated_at` for incremental sync; child edits may not advance it.
- Preserve the original source snapshot and raw prescription text alongside any structured interpretation.
- Preserve both WorkoutItem `name` and nullable `exercise_id` so custom items survive.
- Preserve absolute `position` and separate `order`; derive Durability week/day through a documented calendar rule.
- Reconstruct linked groups after sorting by position: continue a group while the current item has `linked = true`; the first `linked = false` item terminates it.
- Treat group product label as unknown unless explicit source evidence distinguishes superset, giant set, or circuit.
- Treat exercise media import as a separate provenance/rights workflow from metadata import.
- Make publication idempotent and atomic; unresolved references remain staged rather than partially published.

## API surface status

### Sufficiently proven for read-side ETL

- Organization, trainer, and trainer-client reads.
- Exercise library read and organization-owned exercise creation.
- Warmup and cooldown reads.
- Paginated program reads and program detail.
- Program metadata update and program deletion.
- Batched and single Workout reads.
- Workout create, full-object update, and delete with nested WorkoutItems.
- Client schedule-window reads.
- Async assignment enqueue request shape.

### Proven behavioral contracts

- Program → Workout → WorkoutItem → optional Exercise dependency graph.
- Program duplication deep-copies Program, Workout, and WorkoutItem resource rows.
- WorkoutItem presentation order comes from explicit numeric `position`.
- Arbitrary-length forward-linked groups are reconstructable from `linked` flags.
- Operation responses are compound and may expand only the edited child even when the parent references more children.
- `short_description` is generated HTML presentation, not canonical prescription data.
- Shared organization programs permit at least some cross-trainer child-workout mutation.

### Open API/source contracts

- Exact program create/duplicate request endpoint and body.
- Circuit-specific semantics or label.
- Assignment materialization, status, failure, and resulting object lifecycle.
- Locally uploaded-video association with a saved Exercise and authorized download lifecycle.
- Program-delete cascade, soft-delete, or detachment behavior.
- Populated tags/groups, inactive/deleted resources, completion history, and set-level results.
- Rate limits, maximum batch sizes, retry/error schemas, and supported export/authentication mechanism.
- Public API or officially supported integration status; the captures prove an authenticated web API path only.

## Ownership, sharing, and revision design

TrueCoach's shared-program behavior demonstrates a cross-trainer mutation risk: a trainer could add and edit Workout content under a shared Program owned by another trainer, and no audit-history/editor-attribution endpoint was observed.

Durability should instead use:

- organization-wide discover, preview, and copy;
- owner-only editing by default;
- explicit collaborator grants for shared editing;
- deep, owner-scoped copies of mutable program/workout/item structure;
- shared Exercise references governed separately from program ownership;
- immutable and reproducible published revisions;
- explicit amendments for future assigned workouts rather than silent template mutation;
- audit events for creation, edits, publication, collaboration, assignment, and archival.

RLS must enforce organization scope and role checks on every program, revision, assignment, import, note, and audit resource. The live verification confirms that current program content lacks organization ownership and that several assignment/dashboard paths are overly permissive; the replacement access-control design still requires review and approval.

## Risks and required mitigations

| Risk | Current status | Required mitigation |
|---|---|---|
| Lossy prescription parsing | Open design | Raw-text fallback, reversible structured parsing, real-program validation. |
| Week/day interpretation | Partially proven | Preserve flat source position; document derivation; capture same-slot workouts. |
| Circuit labeling | Open | Preserve linked structure and raw flags; require review until explicitly captured. |
| Duplicate/import identity | Proven hazard | Opaque composite external identity; do not use Workout UUID. |
| Incremental sync gaps | Proven hazard | Inspect child resources or re-resolve graphs; do not rely on parent timestamp. |
| Shared-program mutation | Proven hazard | Owner/collaborator policy, revisions, deep copies, audit events. |
| Assignment opacity | Open | Durability-owned assignment state machine; capture TrueCoach materialization only if historical assignments are migrated. |
| Media expiry/rights | Open | Separate metadata and binary transfer, provenance, checksums, explicit rights decision. |
| Delete semantics | Open | Avoid source-side deletion; verify cascade before modeling sync/tombstones. |
| Durability schema gaps | Verified/blocking | Use the live-schema gap report to design ownership, RLS, revisioning, prescription, logging, and import changes before pilot writes. |

## Phase 0 checklist

### Advanced by current evidence

- [x] Prove structured TrueCoach read-side extraction feasibility and domain-model mapping.
- [x] Prove the Program → Workout → WorkoutItem → optional Exercise dependency model.
- [x] Prove authoritative WorkoutItem ordering and linked-group reconstruction behavior.
- [x] Prove Program duplication semantics through WorkoutItem resource identity.
- [x] Inventory observed Program update/delete and Workout create/update/delete contracts.
- [x] Record the initial captured content counts and media-reference inventory.
- [x] Define canonical source identity, provenance, flat timeline, raw prescription, linked-group, and media-descriptor rules.
- [x] Record TrueCoach shared-program mutation evidence and the safer Durability ownership recommendation.
- [x] Verify the live Durability program schema, constraints, cascades, RLS policies, RPCs, triggers, views, grants, and iOS consumers.

These checks mean “sufficient evidence to advance the Phase 0 design,” not “production implementation complete.”

### Still open before Phase 0 design sign-off

- [ ] Design the complete Durability prescription model and validate it against two or three real Tim programs.
- [ ] Resolve organization ownership, collaborators, published revisions, amendments, and audit-event contracts.
- [ ] Complete Tim-specific program/exercise/video inventory and Durability-library overlap analysis.
- [ ] Evaluate built-in TrueCoach export formats and officially supported API/integration status.
- [ ] Capture or explicitly defer circuit labels, assignment lifecycle, local-video association, same-slot ordering, delete cascades, populated tags/groups, and completion history.
- [ ] Define database staging/import-job tables, validation issues, exercise aliases/match decisions, idempotency, atomic publication, and rollback behavior against the verified live schema.
- [ ] Define dashboard review screens and iOS read contracts from the finalized canonical/published model.
- [ ] Complete access-control threat review and approve RLS before pilot data is written.
- [ ] Obtain Phase 0 design-review sign-off.

Prescription evidence collection has started with one real program family and now covers exact reps, timed holds, nested timed efforts, per-side and alternating-side instructions, distance, load ranges, equipment/setup, tempo, rest-between-repetition cues, linked supersets, warmup/cooldown text, and a multiline text-circuit example. This advances—but does not complete—the prescription-model validation item. RPE, percentage loading, rep ranges, per-set variation, explicit circuit metadata, and week-over-week progression still need representative evidence.

## Evidence that would invalidate or materially change this plan

- A later live-schema verification or intervening migration materially changes the verified constraints, policies, RPC behavior, or available extension points.
- TrueCoach's supported customer export excludes the structured resources visible in the authenticated web application.
- Tim's real prescriptions depend on circuit/progression semantics that cannot be preserved as structure plus raw text.
- Media cannot legally or technically be reused and replacement materially changes migration scope.
- Assignment/history migration becomes mandatory despite the source lifecycle remaining unavailable.

Until those conditions are resolved, Phase 1 migrations and pilot writes should not begin.
