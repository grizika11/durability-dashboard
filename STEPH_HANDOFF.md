# Durability Dashboard — Steph Handoff

**Last verified:** 2026-08-23

**Branches:** `jasonph/program-calendar-builder` in `durability-dashboard` and `DurabilityPilot`

**Release state:** Local vertical slice. The roster importer and program-builder work in local Supabase, but the program feature is not deployed to production and is not ready for a production PR.

## Executive summary

The branch proves the complete coach-side workflow locally:

1. Import a roster from CSV/XLS/XLSX, review errors, and create or attach organization athletes.
2. Capture/export TrueCoach data, translate it into a canonical document, validate the corpus, and persist organization-owned programs.
3. Clone an imported program into a mutable multi-week draft.
4. Edit the calendar with drag/drop components, prescriptions, block names, and coach notes.
5. Publish an immutable relational program copy.
6. Assign a published or imported program to several athletes from a real start date.

This is a substantial local prototype, not a production deployment. The largest remaining work is authorization/migrations and iOS contract alignment, rather than basic builder UI work.

## What works locally

- Organization-admin authentication and organization-scoped athlete/team loading.
- Bulk roster import with header detection, validation, dry-run review, chunked upload, and stable row/result identity.
- TrueCoach single-program and 48-program corpus import with preflight validation and idempotent source identity.
- Canonical translation of protocol headers, dose prefixes, circuits, supersets, notes, and prescriptions.
- One-to-twelve-week calendar drafts with drag/drop exercises, blocks, and workouts.
- Editable sets, reps, duration, rest, coach notes, workout titles, and block names.
- Save/reload with optimistic versions, preservation of edits made during an in-flight save, and safe retry after a failed first save.
- Immutable publish, clone-to-draft, org-shared program catalog, and mass assignment.
- Assignment previews based on actual sparse/global workout days and timezone-safe calendar-date arithmetic.
- Generic local demo data and TrueCoach capture/parser utilities.

## Core data flow

```text
Authorized TrueCoach session / HAR files
  -> dashboard scripts (capture, merge, completeness manifest)
  -> TrueCoach source JSON
  -> canonical translator + validator
  -> persist_program_import RPC
  -> programs / program_weeks / program_workouts / movement_blocks
  -> create_draft_from_program RPC
  -> mutable format-v2 JSONB ProgramBuilderDraft
  -> publish_program_draft RPC
  -> new immutable relational Program hierarchy
  -> assign_published_program RPC
  -> user_programs + dated user_workouts
  -> iOS athlete experience (still requires contract/UI hardening)
```

The main design choice is the mutable-document/immutable-publication split. A draft is self-contained JSON so the editor can evolve without mutating imported source rows. Publishing deep-copies the current document into the relational program hierarchy. Assignments point at that frozen version.

## Domain model

```text
Organization
├── ProgramImport
│   ├── source identity + content hash
│   ├── canonical payload archive
│   └── imported Program
├── ProgramBuilderDraft (mutable JSONB, optimistic version)
│   └── published Program
└── Program (immutable source/published hierarchy)
    └── ProgramWeeks
        └── ProgramWorkouts (absolute calendar day_index)
            └── ProgramWorkoutBlocks
                └── MovementBlock
                    └── MovementBlockItems
                        └── Movement

Athlete Profile
└── UserProgram
    └── UserWorkouts (scheduled_date snapshots)
```

## Where to start reading

Recommended order for a first code-reading session:

1. `durability-dashboard/README.md` — local setup and production boundary.
2. `durability-dashboard/src/features/programs/import/CONTRACT.md` — canonical import contract.
3. `durability-dashboard/src/features/programs/import/prepareTrueCoachImport.js` — corpus/single-program preflight.
4. `durability-dashboard/src/features/programs/calendar/calendarDraftModel.js` — pure draft transformations and invariants.
5. `durability-dashboard/src/features/programs/calendar/useCalendarDraft.js` — draft loading, save, versioning, undo/redo.
6. `durability-dashboard/src/features/programs/calendar/ProgramCalendarBuilder.jsx` — feature composition.
7. `durability-dashboard/src/features/programs/calendar/programBuilderService.js` — frontend RPC boundary.
8. `DurabilityPilot/supabase/local/program_import_roundtrip.sql` — canonical-to-relational import.
9. `DurabilityPilot/supabase/local/program_calendar_builder.sql` — draft, clone, publish, catalog, and assignment RPCs.
10. `DurabilityPilot/PROGRAM_CALENDAR_BUILDER_CLAUDE_HANDOFF.md` — detailed SQL/RPC contract and invariants.

For the roster path, begin with `src/pages/RosterUploadView.jsx`, then `src/features/roster/useRosterUpload.js`, `rosterSession.js`, and the `roster-upload` Edge Function in `DurabilityPilot`.

## Getting the local system running

Prerequisites and exact commands are maintained in `durability-dashboard/README.md`. Important constraints:

- Use Node 22 (`.nvmrc`).
- Keep `DurabilityPilot` and `durability-dashboard` as sibling directories.
- `DurabilityPilot/supabase/local-bootstrap.sh` rebuilds the local Docker database. It is destructive to local data and must never be pointed at production.
- The dashboard now fails closed unless `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are supplied.
- Do not place a service-role key in dashboard configuration.

The bootstrap depends on ignored schema-only artifacts:

```text
DurabilityPilot/supabase/local/prod_schema_snapshot.sql
DurabilityPilot/supabase/local/auth_user_triggers.sql
```

Provide these through an approved private channel, or use the documented schema-only refresh command with production read credentials.

The TrueCoach corpus is also private. The currently known complete corpus resolves to 48 programs and has SHA-256:

```text
b0e90f0e989130b57285320b448a27b076fe7eca8207823d88ddaa18cd3cc903
```

Do not commit the corpus, HAR captures, credentials, or generated exports.

## Verification state

Verified on 2026-08-23:

- Dashboard: **27 files, 289 tests passed**.
- Dashboard production build: passed.
- Edited backend test files: `deno check` passed.
- Backend source currently contains **6 import integration tests** and **33 builder integration tests**.
- Both worktrees pass `git diff --check`.

The edited local SQL was deliberately not reapplied to the existing demo database because the supported bootstrap resets local drafts/imports. Before treating the backend cleanup as release-validated, bootstrap a disposable local database and run all 39 Deno integration tests against the newly applied overlays.

## Production blockers

These are intentional handoff items, not hidden TODOs:

### 1. No production migrations

The program SQL lives under `DurabilityPilot/supabase/local/`. These are resettable local overlays, not forward-only migrations. Do not run them against production. Production needs reviewed migrations, staging rehearsal, a rollback plan, and a pilot-organization smoke test.

### 2. Program/movement RLS is too broad

The production-shaped schema snapshot contains public-read policies on program, workout, movement-block, item, and movement tables. Organization-scoped RPCs do not prevent direct PostgREST reads. Define public catalog content versus organization-owned content, then replace the broad policies before importing proprietary programs or coach videos.

### 3. Private coach exercise videos are not implemented

The current movement library is global. Strictly private uploads require an organization-owned metadata model, private storage paths, storage RLS, signed playback URLs, deletion rules, and athlete access through assignment membership.

### 4. iOS multi-week execution is not acceptance-tested

The backend uses absolute `day_index` values across the program. Existing iOS overview code has historically treated workout days as week-local values. Formalize `calendar_day_index` and `day_of_week`, update iOS consumers, and run a real assigned multi-week program end to end before claiming athlete execution support.

### 5. Dependency advisories remain

`npm audit --omit=dev` currently reports 7 findings: 2 high and 5 moderate. The high findings include SheetJS 0.18.5; file and row caps now reduce exposure but do not patch the dependency. Transitive `ws` and React Router advisories also remain. Select supported replacements/upgrades before production release.

### 6. Assignment audit identity is legacy-shaped

`user_programs.assigned_by` references `coaches.id`, while dashboard authorization is profile/auth based. Assignment resolves a matching legacy coach by authenticated email when possible; otherwise the field remains null. A production migration should make audit identity profile/auth-native.

### 7. Some dashboard surfaces are demonstrations

The legacy uploads/parser, legacy builder modal, and send-workout modal include static or simulated behavior. Confirm or remove these surfaces from production scope instead of assuming every visible button has a backend contract.

## Important behavioral tradeoffs

- Imports are idempotent by source identity and content hash. Changed source content requires intentional delete-and-reimport; existing imports are not silently overwritten.
- Corpus preflight validates every program before writes, but persistence is sequential rather than one database-wide transaction. A database error can leave earlier programs imported; retry is idempotent for those successes.
- Published programs are immutable copies. Editing requires creating or continuing a draft and publishing a new program row.
- Assignment is per athlete and intentionally returns mixed outcomes instead of rolling back the whole batch for ordinary skips.
- The canonical translator is deterministic. AI could assist with unmapped/ambiguous source lines, but it should produce reviewable suggestions rather than silently changing the stored contract.

## Suggested production sequence

1. Preserve and tag the local prototype branch.
2. Apply the edited overlays to a disposable local database and run all integration tests.
3. Decide the ownership model for public, organization-private, and athlete-visible content.
4. Write forward-only migrations and restrictive RLS/storage policies.
5. Deploy to staging with a non-proprietary fixture corpus.
6. Update and test the iOS absolute-day/week-local-day contract.
7. Replace or upgrade vulnerable dependencies.
8. Pilot one organization before importing private TrueCoach content.

## Handoff checklist

- [ ] Push both `jasonph/program-calendar-builder` branches.
- [ ] Transfer the two ignored schema-only SQL artifacts securely.
- [ ] Transfer or regenerate the private TrueCoach corpus and verify its checksum.
- [ ] Confirm Steph can bootstrap a fresh disposable local stack.
- [ ] Run 6 import and 33 builder integration tests after the fresh bootstrap.
- [ ] Confirm `npm test` and `npm run build` in the dashboard.
- [ ] Record production ownership/RLS and iOS-contract decisions before opening a production PR.
