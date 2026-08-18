# Program Building & Distribution — Live Schema Verification & Gap Report

**Verification date:** 2026-07-22
**Database:** `atvnjpwmydhqbxjgczti` (PostgreSQL 17.6), Supabase `public` schema
**Method:** Read-only `pg_catalog` / `information_schema` introspection via `supabase/run-sql-remote.sh`, connected as `postgres`. No DDL/DML was executed. RLS was inspected from the catalog (not by role impersonation), so policy *effects* below are derived by reading `USING`/`WITH CHECK` expressions and grants, not by live probing.
**Supersedes for schema facts:** `documentation/architecture/01_DATABASE_ARCHITECTURE.md` (dated Nov 5 2025), which is materially stale — see the discrepancy table in §6.

> This document answers the Phase 0 checklist item *"Verify the live Durability program schema, constraints, cascades, RLS policies, RPCs, triggers, views, grants, and iOS consumers"* in `program-building-phase-0-status.md`. It is verification + design analysis only; it approves no migration.

---

## 1. Executive summary — most consequential findings

Ranked by impact on the Program Building & Distribution project.

1. **Programs have no organization or coach ownership at all.** `programs` has no `organization_id`, no owner/coach FK — only a free-text `created_by` (empty on every row). Program templates are globally readable (`Public read access`, `USING true`). There is no column, constraint, or policy that scopes a program to an org or attributes it to a coach. This is the single biggest blocker for the project's organization-scoped, coach-owned, revisioned model.

2. **"Templates" are actually per-athlete AI-generated program instances, not reusable templates.** All 10 `programs` rows are named `Personalized Durability Program for <user-prefix>` with per-user slugs (`custom-<uid>-<epoch>`). There is one program per athlete-generation event; the documented shared *Durability Pilot* (id 1, slug `durability-pilot`) **no longer exists**. The "template vs instance" architecture in the doc does not describe current behavior. `assign_program(slug)` — which resolves a program by slug — has no shared slug to resolve against.

3. **Assigned workouts are shallow references to mutable templates, not deep snapshots.** `user_workouts.program_workout_id → program_workouts(id) ON DELETE CASCADE`, carrying only `title_snapshot` + `duration_minutes`. `user_workout_movements.movement_block_item_id` and `.movement_id` have **no foreign key and no prescription snapshot**. Editing a template block/item silently changes what a completed workout represents; deleting a `program_workouts` row **cascade-deletes the athlete's historical `user_workouts`**. This directly violates the project requirement that editing/assigning must not mutate historical prescriptions.

4. **Assignment and regeneration are destructive to history.** `assign_program(uuid,text,date,int[])` does `DELETE FROM user_programs WHERE user_id = p_user_id` before inserting. `generate_user_workouts_v2` does `DELETE FROM user_workouts WHERE user_program_id = …` before regenerating. There is no versioning, so re-assigning or re-generating destroys prior completion data (`user_workouts.status/completed_at`, and any child rows via cascade).

5. **`anon` and `authenticated` hold full DML (INSERT/UPDATE/DELETE/TRUNCATE) grants on every program-lifecycle table.** RLS is the *only* gate, and **RLS is not FORCED on any table** (`relforcerowsecurity = false` everywhere) — so `service_role` and the table owner bypass it entirely.

6. **Blanket-permissive "coach dashboard" RLS policies expose cross-user / cross-org writes to the `anon` role.** `user_programs` has `coach dashboard insert user_programs` (`WITH CHECK true`) and `coach dashboard update user_programs` (`USING true`) for `{anon, authenticated}` — i.e. **any caller holding the anon key can create or modify any athlete's program assignment for any organization**, with no owner or org check. `coaches` (`SELECT/INSERT true` for anon — exposes coach emails) and `uploaded_workouts` (`SELECT/INSERT true` for anon — every coach's uploads cross-readable) are similarly open.

7. **SECURITY DEFINER workout RPCs perform no ownership check and are `anon`-executable.** `complete_user_workout_v2(int,…)`, `update_user_workout_status(text,…)`, and `update_user_workout_movement(int,…)` look up rows by raw id and mutate them with no `auth.uid()` / `can_act_for` verification. Any anon caller can complete or edit any athlete's workout by guessing/enumerating integer ids. The `assign_program(uuid,text)` 2-arg overload is likewise anon-executable with no `can_act_for` guard.

8. **No structured set-level athlete logging exists — in schema or in data.** The finest prescription grain is `movement_block_items` (typed `sets`/`reps`/`duration_seconds`/`rest_seconds`/`weight_kg` — one row per exercise, *not* per set). The finest logging grain is `user_workout_movements` (per block-item, no per-set rows, no actual load/reps columns) and it has **0 rows**. `user_workout_blocks` (0 rows) and both completion-survey tables (`workout_completion_surveys`, `post_workout_surveys`, 0 rows each) capture only session-level RPE/pain. Set-level logging would be net-new.

9. **The prescription model cannot represent TrueCoach content without extension.** `movement_block_items` has no field for free-text prescription, tempo, %-of-max load, RPE target, per-side work, or superset/circuit grouping. `default_dose` (jsonb) is the only flex point. Importing TrueCoach `info` strings, linked-groups, and rest days would be lossy.

10. **Coaches are a disconnected identity silo.** `coaches` (uuid PK, unique `email`) is separate from `profiles`/`auth.users` and from `organization_members`. `teams.coach_id` and `user_programs.assigned_by` reference `coaches(id)`, while all org-scoping/RLS identity (`can_org_admin`, `can_act_for`, `get_profiles_visible_to`) is keyed on `profiles.id = auth.uid()`. There is no FK linking a coach row to an auth user, so coach attribution is not enforceable by RLS.

11. **Org/team scoping is well-built — but only for org/team tables, not for programs.** `organizations`, `organization_members`, `teams`, `team_members` use `can_org_admin`/`can_org_member` SECURITY DEFINER helpers correctly. Athlete-program visibility for coaches rides on `get_profiles_visible_to(auth.uid())` (org-admins can `SELECT` same-org athletes' `user_programs`/`user_workouts`). But no program-lifecycle table carries an `organization_id`, so org isolation for program *content* is not modeled at all.

12. **Several SECURITY DEFINER functions have no pinned `search_path`** (`assign_program(uuid,text)`, `auto_generate_user_workouts_v2`, `complete_user_workout_v2`, `notify_program_ready`, `get_current_week_for_user_program`), a standard search-path-injection hardening gap. The roster and newer org functions do pin `search_path=public`.

---

## 2. Live relationship diagram — program lifecycle

```mermaid
flowchart TD
  subgraph TEMPLATE["Program content (global, Public-read, no org/coach scope)"]
    P["programs<br/>(10 rows; per-athlete, no org_id)"]
    PW["program_weeks (109)"]
    PWO["program_workouts (445)"]
    PWB["program_workout_blocks (443)"]
    MB["movement_blocks (513)"]
    MBI["movement_block_items (3982)<br/>sets/reps/dur/rest/weight_kg + default_dose jsonb"]
    M["movements (107)"]
    MC["movement_content (107)"]
  end

  P -->|program_id ON DELETE CASCADE| PW
  PW -->|week_id / program_week_id CASCADE| PWO
  P -.->|program_id CASCADE| PWO
  PWO -->|program_workout_id CASCADE| PWB
  MB -->|movement_block_id CASCADE| PWB
  MB --> MBI
  M --> MBI
  M --> MC

  subgraph INSTANCE["Per-athlete instances (owner-scoped RLS)"]
    UP["user_programs (14)<br/>UNIQUE(user_id,program_id); assigned_by→coaches; team_id→teams; source"]
    UW["user_workouts (625)<br/>title_snapshot only (shallow)"]
    UWM["user_workout_movements (0)<br/>NO FK to template; per-item not per-set"]
    UWB["user_workout_blocks (0)"]
  end

  P -->|program_id CASCADE| UP
  UP -->|user_program_id CASCADE| UW
  PWO -->|program_workout_id CASCADE ⚠ history| UW
  UW -->|user_workout_id CASCADE| UWM
  MBI -.->|movement_block_item_id: NO FK ⚠| UWM
  UW -->|user_workout_id CASCADE| UWB
  PWB -->|program_workout_block_id ON DELETE RESTRICT| UWB

  subgraph ORG["Org / coach / team (can_org_* RLS)"]
    ORGZ["organizations (4)"]
    OM["organization_members (33)<br/>profile_id→profiles, role admin|user"]
    T["teams (5) coach_id→coaches"]
    TM["team_members (0)"]
    CO["coaches (1) — separate identity silo"]
    UWK["uploaded_workouts (0)<br/>coach_id→coaches; raw_content, parsed_movements jsonb"]
  end

  ORGZ --> OM
  ORGZ --> T
  T --> TM
  CO --> T
  CO -.->|assigned_by| UP
  T -.->|team_id| UP
  CO --> UWK
  PROF["profiles (37)<br/>organization_id, organization_role, account_type"] --> OM

  classDef warn fill:#fee,stroke:#c00;
  class UWM,UW warn;
```

Legend: solid = enforced FK; dashed = reference with **no FK**; ⚠ = history/immutability hazard. Row counts are live `COUNT(*)` as of the verification date.

---

## 3. Table-by-table schema inventory

RLS is **enabled** on every table listed and **forced on none**. All tables grant full DML to `anon`, `authenticated`, `service_role`. Only columns/keys material to the project are annotated; timestamps (`created_at`/`updated_at` via `update_updated_at_column` BEFORE-UPDATE triggers) and generated `string_id text = (id)::text` columns are present on most template/instance tables and omitted for brevity except where noted.

### 3.1 `programs` (10 rows, all `is_active=true`)
- PK `id` serial. No unique constraint on `slug` (nullable text). No `organization_id`, no owner FK.
- Columns: `name` (NOT NULL), `description`, `duration_weeks int default 1`, `difficulty_level`, `is_active bool default true`, `slug`, `workouts_per_week int default 3`, `version int default 1`, `created_by text` (empty), `weeks int`, `string_id` generated.
- **Column drift:** both `duration_weeks` (=1 on all rows) and `weeks` (=12 on all rows) exist and disagree; downstream code uses `COALESCE(weeks, duration_weeks)` (see `programs_ios`).
- No check constraints. FKs: none outbound. Referenced by `program_weeks`, `program_workouts`, `user_programs` (all `ON DELETE CASCADE`).
- RLS: single policy `Public read access` SELECT `{public}` `USING true`. **No INSERT/UPDATE/DELETE policy** → writes via PostgREST are default-denied for anon/authenticated; only `service_role`/owner can write.

### 3.2 `program_weeks` (109)
- PK `id`. FK `program_id → programs(id) ON DELETE CASCADE`.
- Columns: `week_number int NOT NULL`, `week_index int`, `name`, `description`, `order_index int default 0`.
- RLS: `Public read access` SELECT only.

### 3.3 `program_workouts` (445)
- PK `id`. **Two** week FKs: `program_week_id → program_weeks(id) CASCADE` (legacy) and `week_id → program_weeks(id) CASCADE` (current). FK `program_id → programs(id) CASCADE`.
- Columns: `name NOT NULL`, `title`, `description`, `day_of_week int` (**integer**, not text as documented), `order_in_week int`, `day_index int`, `duration_minutes int`.
- RLS: `Public read access` SELECT only.

### 3.4 `program_workout_blocks` (443)
- PK `id`. FKs `program_workout_id → program_workouts(id) CASCADE`, `movement_block_id → movement_blocks(id) CASCADE`.
- Columns: `sequence int default 1`, `block_order int` (legacy).
- RLS: `Public read access` SELECT only. **Many-to-one to `movement_blocks`** → a block can be linked by multiple workouts (shared-block edit hazard, §7 Q4).

### 3.5 `movement_blocks` (513)
- PK `id`. FK `block_type_id → block_types(id)` (**no ON DELETE action** = NO ACTION).
- Columns: `name NOT NULL`, `description`, `duration_minutes`, `order_index default 0`, `slug`, `required_equipment jsonb default '[]'`.
- No org/coach ownership. RLS: `Public read access` + duplicate `Allow authenticated users to read` + `coach dashboard read` (all SELECT true).

### 3.6 `movement_block_items` (3982)
- PK `id` bigint. FKs `movement_block_id → movement_blocks(id) CASCADE`, `movement_id → movements(id) CASCADE`.
- **Prescription columns:** `sets int default 1`, `reps int`, `duration_seconds int`, `rest_seconds int default 0`, `weight_kg numeric(5,2)`, `order_index default 0`, `flow_type text CHECK IN ('mobility','functional')`, `default_dose jsonb default '{}'`.
- **No** tempo, RPE target, %-load, per-side, grouping, or free-text prescription column. RLS: three SELECT-true policies (public/authenticated/coach), no write policy.

### 3.7 `movements` (107) / `movement_content` (107)
- `movements`: PK `id`; `name NOT NULL`, `video_url`, several `default_*_impact_vector jsonb`, `is_assessment bool default false`, `required_equipment jsonb`. Note actual column is `default_injury_impact_vector` (doc says `default_injury_flags`). No org/coach scope.
- `movement_content`: PK `id`; FK `movement_id → movements(id) CASCADE`; rich text fields (`short_description`, `long_description`, `video_url`, `thumbnail_url`, `instructions`, `tips`, `common_mistakes`, `modifications`, `progressions`).
- RLS on both: SELECT-true only; `movement_content` has a single `Public read access`. **No write policy** → authenticated users cannot modify global movement content via PostgREST (only service_role). (§7 Q: authenticated cannot modify shared movement content — correct, by absence of a write policy despite the DML grant.)

### 3.8 `user_programs` (14) — instance root
- PK `id`. **UNIQUE `(user_id, program_id)`.**
- FKs: `program_id → programs(id) ON DELETE CASCADE`; `assigned_by → coaches(id)` (no delete action); `team_id → teams(id)` (no delete action).
- Columns incl. new ones absent from docs: `assigned_by uuid`, `assigned_at timestamptz`, `team_id uuid`, `source text NOT NULL default 'ai' CHECK IN ('ai','coach','self','upload')`, `coach_notes text`.
- Checks: `status IN ('planned','active','completed','paused')`; `program_status IN ('pending','ready','active','paused','completed')`; `workouts_per_week BETWEEN 1 AND 7`.
- **`program_recommendation` is `text`** (doc claims jsonb; there is even a btree index `idx_user_programs_program_recommendation` on this text column).
- RLS: owner policies (`user_id = auth.uid()` for SELECT/INSERT/UPDATE/DELETE) + org-admin SELECT via `get_profiles_visible_to` **+ wide-open** `coach dashboard insert` (`WITH CHECK true`) and `coach dashboard update` (`USING true`) for `{anon,authenticated}`. Permissive policies OR together → the `true` policies dominate for writes.

### 3.9 `user_workouts` (625)
- PK `id`. FKs `user_program_id → user_programs(id) CASCADE`, `program_workout_id → program_workouts(id) CASCADE` (**template delete cascades into athlete history**).
- Columns: `week_start_date date NOT NULL`, `scheduled_date date` (nullable — see RPC drift §4), `status default 'scheduled' CHECK IN ('scheduled','in_progress','completed','skipped')`, `rpe_session double precision`, `duration_minutes`, `duration_minutes_actual`, `week_index`, `day_index`, `title_snapshot`, `workout_number`, `completed_at`, `completed_date`, `user_notes`.
- Check `completed_date IS NULL OR completed_at IS NOT NULL`.
- RLS: owner via `user_program_id IN (…user_id = auth.uid())`, plus org-admin SELECT via `get_profiles_visible_to`. No anon "coach dashboard" write policy here (so anon cannot directly insert `user_workouts` — generation runs through SECURITY DEFINER RPC).

### 3.10 `user_workout_movements` (0) — set/movement logging layer
- PK `id`. **Only FK is `user_workout_id → user_workouts(id) CASCADE`.** `movement_block_item_id` and `movement_id` are plain integers with **no FK** → they can dangle if a template row is deleted.
- UNIQUE `(user_workout_id, movement_block_item_id)`. Check `status IN ('pending','in_progress','completed','skipped')`. Columns: `rpe int`, `notes`, `completed_at`. **No actual sets/reps/load columns; no per-set rows.**
- RLS: owner (`ALL`) via join to `user_programs.user_id = auth.uid()`; org-admin SELECT via `get_profiles_visible_to`. **Empty in production.**

### 3.11 `user_workout_blocks` (0) — new block-instance layer (undocumented)
- PK `id` bigint. FKs `user_workout_id → user_workouts(id) CASCADE`, `program_workout_block_id → program_workout_blocks(id) **ON DELETE RESTRICT**`.
- UNIQUE `(user_workout_id, program_workout_block_id)`. Check `status IN ('pending','in_progress','completed','skipped')`, `block_difficulty BETWEEN 1 AND 10`.
- RLS: owner-scoped (`uwb_select_own`/`insert_own`/`update_own` via user_programs join). Empty in production.

### 3.12 `uploaded_workouts` (0) — coach import staging (undocumented; TrueCoach-relevant)
- PK `id` uuid. FK `coach_id → coaches(id) ON DELETE SET NULL`.
- Columns: `name NOT NULL`, `description`, `raw_content text`, `file_url`, `file_type CHECK IN ('image','pdf','excel','text','template')`, `parsed_movements jsonb NOT NULL default '[]'`, `tags text[] default '{}'`, `status text NOT NULL default 'draft' CHECK IN ('draft','parsed','published')`.
- RLS: `coach dashboard insert` (`WITH CHECK true`) + `coach dashboard read` (`USING true`) for `{anon,authenticated}` → **all coaches' uploads are cross-readable/insertable by anon.** No update/delete policy.

### 3.13 `external_workouts` (0) — athlete-logged non-app workouts
- PK `id` uuid. FK `user_id → profiles(id) ON DELETE CASCADE`. Owner-scoped RLS (`auth.uid() = user_id` for all four commands). RPE/pain checks 1–10. Not a coach-authoring surface.

### 3.14 Org / coach / team tables
- `organizations` (4): PK `id` uuid, UNIQUE `slug`. RLS: any authenticated may INSERT (`WITH CHECK true`); SELECT limited to members; UPDATE limited to `role='admin'` members.
- `organization_members` (33): PK `id`; FKs to `organizations` and `profiles` (both CASCADE); UNIQUE `(organization_id, profile_id)`; check `role IN ('admin','user')`. RLS via `can_org_admin` (write) and `get_organization_members_visible_to` (read).
- `teams` (5): FKs `coach_id → coaches(id) ON DELETE SET NULL`, `organization_id → organizations(id) CASCADE`. RLS via `can_org_admin`/`can_org_member`. BEFORE trigger `enforce_team_organization_change`.
- `team_members` (0): FKs to `teams`/`profiles` (CASCADE), UNIQUE `(team_id, profile_id)`. RLS via `can_org_admin`/`can_manage_team_membership`. BEFORE trigger `enforce_team_member_organization`.
- `coaches` (1): PK `id` uuid, UNIQUE `email`, check `role IN ('coach','pt','admin')`. **No FK to profiles/auth.** RLS: `coach dashboard read`/`insert` `true` for anon.
- `profiles` (37): PK `id` uuid; org denormalization columns `account_type NOT NULL`, `organization_id uuid`, `organization_role text`, plus `must_change_password NOT NULL`, `grade`, `date_of_birth`. RLS owner + `get_profiles_visible_to`.

### 3.15 Views
- `program_structure_optimized` — denormalized program→week→workout (`WHERE is_active`); hardcodes `phase_*` fields to 0/''. Live.
- `programs_ios`, `program_weeks_ios`, `program_workouts_ios`, `program_workout_blocks_ios`, `user_programs_ios`, `user_workouts_ios` — **still present** (doc claims all `*_ios` views were dropped). They cast `string_id AS id` for the iOS client. `programs_ios` uses `COALESCE(weeks, duration_weeks)`.
- `org_members_readable` — helper view for org membership.

---

## 4. RPC / function & trigger inventory

37 functions in `public`. Program-lifecycle-relevant functions, with overloads, security, and behavior:

| Function (signature) | Ret | Security | search_path | Exec roles | Behavior & hazards |
|---|---|---|---|---|---|
| `assign_program(uuid, text)` | TABLE(success,message,uwp_id) | DEFINER | **(none)** | anon, auth, service | Idempotent upsert `ON CONFLICT (user_id,program_id)`; hardcoded 12-week recommendation text. **No `can_act_for` check.** |
| `assign_program(uuid, text, date, int[])` | jsonb | DEFINER | public | anon, auth, service | **`DELETE FROM user_programs WHERE user_id`** then insert with `program_status='ready'` (fires generation + notify triggers). Guards with `can_act_for` **only when `auth.uid()` is not null** (i.e. anon/service bypass the guard). Default `p_day_offsets={0,1,3,4}`. |
| `generate_user_workouts_v2(uuid, int, date)` | TABLE | DEFINER | public | anon, auth, service | **`DELETE FROM user_workouts`** for the user_program, then inserts using `week_id`/`week_number`, Sunday-anchored, sets `week_start_date`/`week_index`/`day_index`/`title_snapshot`. `can_act_for` guard (auth-only). This is the overload the auto-trigger calls. |
| `generate_user_workouts_v2(int, date)` | void | DEFINER | public | anon, auth, service | Monday-anchored, dynamic day-offset by `workouts_per_week`; inserts `scheduled_date` but **not** `week_start_date` (which is `NOT NULL`) → this overload would violate the constraint; effectively dead/unused. |
| `auto_generate_user_workouts_v2()` | trigger | DEFINER | **(none)** | — | AFTER INSERT on `user_programs`; calls the (uuid,int,date) overload. Any insert (incl. anon via coach policy) triggers generation. |
| `complete_user_workout_v2(int, int, float8)` | TABLE | DEFINER | **(none)** | anon, auth, service | Marks a `user_workouts` row completed **by id, no ownership check.** |
| `update_user_workout_status(text, text)` | json | DEFINER | public | anon, auth, service | Sets status by id (cast from text), **no ownership check.** |
| `update_user_workout_movement(int,int,int,text,text,int)` | json | DEFINER | public | anon, auth, service | Upserts `user_workout_movements`, **no ownership check.** |
| `get_todays_workout_for_user(uuid)` | TABLE | DEFINER | public | anon, auth, service | Read. |
| `get_current_week_for_user_program(int)` | TABLE | DEFINER | **(none)** | anon, auth, service | Read. |
| `get_week_summary_for_user(uuid,int)` / `get_workout_progress(int)` / `count_workouts_this_week(uuid)` | — | DEFINER | — | anon, auth, service | Read/aggregate. |
| `can_act_for(uuid, uuid)` | bool | DEFINER | public | anon, auth, service | True if requester==target OR requester is admin of an org the target belongs to. |
| `can_org_admin(uuid,uuid)` / `can_org_member(uuid,uuid)` | bool | DEFINER | public | (member: auth+service) | Org role checks used by org/team RLS. |
| `get_profiles_visible_to(uuid)` | SETOF uuid | DEFINER | public | anon, auth, service | Self + all profiles sharing an org where requester is admin. Drives coach visibility of athlete programs/workouts. |
| `roster_upsert_org_user(...)` | TABLE | DEFINER | public | **service_role only** | Roster import; creates profile + org membership. |
| `roster_assign_team(...)` | TABLE | DEFINER | public | **service_role only** | Roster team assignment. |
| `handle_new_user()` | trigger | DEFINER | public | — | AFTER INSERT on `auth.users`; creates `profiles` row, links existing same-email profile's org memberships. |
| `set_assessment_completed(uuid)` | void | DEFINER | public | anon, auth, service | Assessment flow. |
| `safe_assign_default_program()` | trigger | INVOKER | (none) | — | No-op (returns NEW). |

### Triggers on lifecycle tables

| Table | Trigger | Timing/event | Function |
|---|---|---|---|
| `auth.users` | `on_auth_user_created` | AFTER INSERT | `handle_new_user()` |
| `user_programs` | `trigger_auto_generate_user_workouts_v2` | AFTER INSERT | `auto_generate_user_workouts_v2()` — auto-builds all workouts |
| `user_programs` | `on_program_ready_insert` | AFTER INSERT WHEN `program_status='ready'` | `notify_program_ready()` (DEFINER, no search_path) |
| `user_programs` | `on_program_ready_update` | AFTER UPDATE WHEN status→'ready' | `notify_program_ready()` |
| `teams` | `enforce_team_organization_change` | BEFORE INS/UPD of org_id | `enforce_team_organization_change()` |
| `team_members` | `enforce_team_member_organization` | BEFORE INS/UPD | `enforce_team_member_organization()` |
| all template/instance tables | `update_*_updated_at` | BEFORE UPDATE | `update_updated_at_column()` |

**No trigger enforces snapshot immutability** on `user_workouts`/`user_workout_movements`, and **no trigger blocks template edits/deletes** that would rewrite history.

---

## 5. RLS / access-control matrix

Effects are derived from policy expressions + grants (not live-probed). "Athlete" = authenticated user acting on their own data. "Same-org admin" = `organization_members.role='admin'` sharing an org with the target athlete. "Diff-org admin" = admin of an unrelated org. `anon` = holder of the anon API key (the coach dashboard's role). `service_role` bypasses RLS entirely (RLS not forced).

| Resource / action | anon (dashboard key) | Athlete (own) | Same-org admin | Diff-org admin | service_role |
|---|---|---|---|---|---|
| `programs` etc. **read** | ✅ (Public read) | ✅ | ✅ | ✅ (global) | ✅ |
| `programs`/`program_*`/`movement_content` **write** | ❌ no policy | ❌ | ❌ | ❌ | ✅ (bypass) |
| `movements`/`movement_blocks`/`movement_block_items` **write** | ❌ no policy | ❌ | ❌ | ❌ | ✅ |
| `user_programs` **read** | ✅ **(true)** | ✅ own | ✅ via `get_profiles_visible_to` | ❌ (auth path) / ✅ **(anon path)** | ✅ |
| `user_programs` **insert/update** | ✅ **(true — any user)** | ✅ own | ✅ (`can_act_for` via RPC) | ❌ (auth) / ⚠️ **✅ via anon key** | ✅ |
| `user_workouts` read | ❌ (no anon policy) | ✅ own | ✅ (`get_profiles_visible_to`) | ❌ | ✅ |
| `user_workouts` write (direct) | ❌ | ✅ own | ❌ (only own) | ❌ | ✅ |
| `user_workouts` complete/status **via DEFINER RPC** | ⚠️ **✅ any id** | ✅ | ✅ | ⚠️ **✅ any id** | ✅ |
| `user_workout_movements` | ❌ direct anon | ✅ own | ✅ read | ❌ | ✅ / ⚠️ via `update_user_workout_movement` RPC any id |
| `coaches` read/insert | ⚠️ **✅ all (emails)** | ✅ | ✅ | ✅ | ✅ |
| `uploaded_workouts` read/insert | ⚠️ **✅ all coaches** | ✅ | ✅ | ✅ | ✅ |
| `organizations` insert | — | ✅ any authenticated | ✅ | ✅ | ✅ |
| `organizations` update | ❌ | ❌ | ✅ (admin) | ❌ | ✅ |
| `organization_members` / `teams` / `team_members` write | ❌ (auth path) | ❌ | ✅ (`can_org_admin`) | ❌ | ✅ |

⚠️ marks the exploitable gaps. The core problem: **the coach dashboard authenticates with the `anon` key and relies on `USING true` policies, so org isolation is not enforced on the write paths that matter (`user_programs`, `coaches`, `uploaded_workouts`), and DEFINER RPCs let anon mutate any athlete's workouts by id.**

---

## 6. Documentation vs. live-schema discrepancies

Against `documentation/architecture/01_DATABASE_ARCHITECTURE.md` ("AUTHORITATIVE", Nov 5 2025).

| # | Doc claim | Live reality |
|---|---|---|
| 1 | Programs are shared templates; *Durability Pilot* = id 1, slug `durability-pilot`; 2 active programs | 10 programs, all per-athlete AI-generated (`custom-<uid>-<epoch>`); no `durability-pilot` slug; no shared template exists |
| 2 | `user_programs.program_recommendation` is JSONB | It is `text` (with a btree index on it) |
| 3 | `program_workouts.day_of_week` is TEXT (legacy) | It is `integer` |
| 4 | `movements.default_injury_flags` | Column is `default_injury_impact_vector` |
| 5 | All `*_ios` views dropped in `20251002203000` | `programs_ios`, `program_weeks_ios`, `program_workouts_ios`, `program_workout_blocks_ios`, `user_programs_ios`, `user_workouts_ios` all still present |
| 6 | 12 weeks × 4 workouts; 48 workouts/program | Varies per program: 4×12, 5×12 (60), irregular (9 weeks/35). `programs.weeks=12` but `duration_weeks=1` |
| 7 | "16 RPC functions" | 37 functions; `assign_program` and `generate_user_workouts_v2` each have **2 overloads** |
| 8 | Counts: 24 weeks, 96 workouts, 96 blocks, 68 movement_blocks, 452 items, 102 movements | 109 weeks, 445 workouts, 443 blocks, 513 movement_blocks, 3982 items, 107 movements/content |
| 9 | "All tables have RLS enabled" (implies protected) | RLS enabled but **forced on none**; `anon`/`authenticated` hold full DML; multiple `USING true` policies |
| 10 | Snapshot pattern ensures assigned programs are consistent if templates change | Only `title_snapshot`/`duration` are snapshotted; prescription is a live reference; template delete cascades into history |
| 11 | `assign_program(p_user_id, p_program_slug, p_start_date, p_day_offsets)` returns `{id}` | Correct, but a **second 2-arg overload** exists with different (upsert, non-destructive) semantics and no auth guard; also destructive DELETE not documented on the 4-arg |
| 12 | Doc omits: `coaches`, `organizations`, `organization_members`, `teams`, `team_members`, `user_workout_blocks`, `uploaded_workouts`, `external_workouts`, `workout_completion_surveys`, `profile_frequency`, `durability_goals`, `profile_durability_goals`, roster/org RPCs | All present live (post-dating the doc) |

---

## 7. Explicit answers to the ten design questions

1. **Arbitrary program lengths or 12×4?** Structurally arbitrary — no check pins weeks/day counts (`duration_weeks` default 1, `workouts_per_week` free 1–7 via `user_programs` check). Live data already varies (5×12=60, a 9-week program). But the *documented* generator convention and the hardcoded recommendation text assume 12 weeks, and `generate_user_workouts_v2`'s day-offset map only special-cases 3/4/5 per week. So: schema permits arbitrary lengths; generation logic is partly hardcoded to small weekly cadences.

2. **Weeks/days/ordering/rest days.** Weeks: `program_weeks.week_number`/`week_index`/`order_index`. Days: `program_workouts.day_index` (plus legacy `day_of_week int`, `order_in_week`). Block order within a workout: `program_workout_blocks.sequence` (legacy `block_order`). Item order: `movement_block_items.order_index`. Instance scheduling: `user_workouts.week_start_date` + `week_index`/`day_index` (or `scheduled_date` from the unused overload). **There is no rest-day representation** — no `rest_day` flag anywhere; rest days are implicit gaps in the offset schedule.

3. **Sets/reps/duration/rest/tempo/RPE/%-load/per-side/supersets/circuits/free-text.** Only `sets`, `reps`, `duration_seconds`, `rest_seconds`, `weight_kg` exist as typed columns on `movement_block_items`, plus a `default_dose jsonb` catch-all and `flow_type`. **Tempo, RPE target, %-of-max load, per-side work, superset/circuit grouping, and free-text prescription have no storage** (grouping is only implied by `program_workout_blocks.sequence`). Actual per-set athlete results: none.

4. **Shared reusable blocks — silent edit propagation?** Yes, structurally: `program_workout_blocks` is many-to-one to `movement_blocks`, so one `movement_blocks` row (and its `movement_block_items`) can be referenced by multiple programs/workouts, and there is no versioning — editing a block would change every consumer. In current data blocks appear largely per-generated (513 blocks vs 443 links), so the hazard is latent rather than active, but the model does not prevent it.

5. **What is copied vs referenced on assignment?** Almost nothing is copied. `assign_program`/insert into `user_programs` + the auto-trigger create `user_workouts` rows that **reference** `program_workout_id` and copy only `title_snapshot` and `duration_minutes`. Blocks, items, sets/reps, and movement identity are **not** snapshotted — they are resolved live from the template at read time.

6. **Can an assigned program be edited safely without changing history?** No. There is no per-assignment prescription snapshot and no revision/version concept. Editing `movement_block_items`/`movement_blocks`/`program_workouts` retroactively changes what past `user_workouts` mean; deleting a `program_workouts` row cascade-deletes the athlete's `user_workouts` (and their movement/block children). Re-assigning (`assign_program` 4-arg) or re-generating deletes prior instance rows outright.

7. **Structured set-level athlete logging?** No. Finest grain is `user_workout_movements` (per block-item, not per set; no actual-load/actual-reps columns) and it is empty. `user_workout_blocks` and the two completion-survey tables are session/block-level RPE/pain only, all empty. Completion in practice is just `user_workouts.status/completed_at`.

8. **How are programs org-scoped and coach-attributed?** They are not. `programs` has no `organization_id` and no coach FK (`created_by` is empty text). The only coach linkage in the whole lifecycle is `user_programs.assigned_by → coaches(id)` and `team_id → teams(id)` on the *instance*, not the program. Coach attribution of *content* does not exist.

9. **Templates global, org-owned, coach-owned, or mixed?** Global. All program/movement content is world-readable with no ownership column. Ownership/scoping exists only for `organizations`/`teams`/`members`, which are disjoint from program content.

10. **Which constraints/policies block the TrueCoach import pipeline?**
    - `UNIQUE(user_programs.user_id, program_id)` + destructive `assign_program`/`generate` → re-import and multi-program-per-athlete patterns need redesign.
    - No org/coach ownership on `programs` → imported programs can't be attributed or org-scoped.
    - No revision/version/publish/immutability model → conflicts with the plan's "immutable published revisions."
    - `movement_block_items` typed-only prescription → lossy for TrueCoach `info`, %-load, tempo, RPE, per-side, superset/circuit; needs raw-text + structured extension.
    - No external-id mapping / import-envelope / validation-issues tables → `uploaded_workouts` is single-table coach staging only (`raw_content`, `parsed_movements jsonb`), no per-entity `(source_system,type,source_id)` identity.
    - Anon-permissive RLS on `user_programs`/`coaches`/`uploaded_workouts` and no-org-check DEFINER RPCs → must be closed before any pilot write.
    - `coaches` identity silo (no FK to auth/profiles) → import attribution can't ride existing RLS identity.
    - No deep snapshot on assignment → assigned/published content must not be a live template reference.

---

## 8. Recommendations (design decisions — not yet approved)

Separated by type; each maps to evidence above. These are recommendations for the Program Building & Distribution design, pending Ben/Steph review.

### 8.1 Access control — required before any pilot write
- **Remove the blanket `coach dashboard` `USING true` / `WITH CHECK true` policies** on `user_programs`, `coaches`, `uploaded_workouts` (and the anon read on `coaches`). Replace with org/coach-scoped policies keyed on authenticated identity.
- **Move the coach dashboard off the `anon` key** onto authenticated coach sessions, or route all coach writes through `service_role` edge functions / `SECURITY DEFINER` RPCs that enforce `can_act_for`/org checks.
- **Add ownership checks** to `complete_user_workout_v2`, `update_user_workout_status`, `update_user_workout_movement`, and `assign_program(uuid,text)` (verify `auth.uid()` owns or `can_act_for` the target). Remove or restrict the guard-less `assign_program` 2-arg overload.
- **Pin `search_path=public`** on every SECURITY DEFINER function currently missing it.
- Consider `ALTER TABLE … FORCE ROW LEVEL SECURITY` on sensitive tables and revoking direct table DML from `anon`/`authenticated`, forcing all writes through vetted RPCs.

### 8.2 Program ownership, revisions, immutability
- Add `organization_id` (and coach owner) to a new program-authoring model; reconcile the `coaches` silo with `profiles`/`organization_members` (add an FK from `coaches` to `auth.users`/`profiles`, or fold coaches into org-membership roles).
- Introduce **published revisions**: an immutable revision row per program version, with owner-only edit + explicit collaborator grants (matches the phase-0 sharing recommendation).
- Enforce org-scope RLS on all new program/revision/assignment/import/audit tables via `can_org_admin`/`can_org_member` (the pattern already proven on `teams`).

### 8.3 Assignment = deep snapshot
- On assignment, **deep-copy** the prescription (workout → block → item, with all prescription fields) into per-athlete instance rows, or snapshot a `revision_id` + full prescription JSON, so template edits never rewrite history.
- Replace destructive `DELETE`-then-insert assignment/generation with append + versioned supersede; never cascade template deletes into `user_workouts`.

### 8.4 Prescription & logging model
- Extend the item model with: raw free-text `prescription`, plus structured `tempo`, `rpe_target`, `percent_load`, `per_side bool`, and an explicit **grouping** construct (superset/circuit with order + `linked`-style chain) to receive TrueCoach content losslessly.
- Add real **set-level logging** (per-set actual reps/load/RPE) if athlete logging is in scope — none exists today.

### 8.5 Import pipeline scaffolding
- Add staging/import tables aligned to the canonical envelope in `program-building-phase-0-status.md`: `external_id_map (source_system, object_type, source_id)`, per-import `validation_issues`, exercise alias/match decisions, and idempotent/atomic publication — beyond the current single `uploaded_workouts` staging table.
- Treat media (video URLs / attachments) as a separate provenance/rights phase writing to `movement_content`.

### 8.6 Documentation
- Rewrite `01_DATABASE_ARCHITECTURE.md` from this verification (see §6); it is materially inaccurate on program semantics, column types, view state, RLS posture, and counts.

---

## Appendix — verification queries

All queries were read-only catalog introspection run via `supabase/run-sql-remote.sh` (scripts under the session scratchpad): table/RLS enumeration from `pg_class`/`pg_stat_user_tables`; columns from `pg_attribute`/`pg_attrdef`; constraints from `pg_constraint` (`pg_get_constraintdef`); indexes from `pg_indexes`; policies from `pg_policies`; triggers from `pg_trigger` (`pg_get_triggerdef`); grants from `information_schema.role_table_grants`; function metadata from `pg_proc` (`proconfig`, `has_function_privilege`) and bodies from `pg_get_functiondef`; view definitions from `pg_get_viewdef`; row counts from live `COUNT(*)`. No object was created, altered, or dropped. Row counts are as of 2026-07-22 and drift with use.
