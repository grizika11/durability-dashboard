# Durability Coaching Dashboard — Claude Code Guide

## Project Overview

React + Vite coaching dashboard for the Durability iOS app. Organization administrators use it to view athlete movement assessments, manage rosters and teams, build workout programs, schedule sessions, and analyze trends.

## Stack

- React 18 with JavaScript (no TypeScript)
- Vite 5
- React Router 6 at the application shell only
- Recharts 3
- SheetJS (`xlsx`) for CSV/Excel imports
- Supabase backend (`atvnjpwmydhqbxjgczti`)
- Inline styles throughout (no Tailwind, CSS modules, or icon library)

## Live File Structure

```text
src/
├── main.jsx                  # React root, ErrorBoundary, and BrowserRouter
├── App.jsx                   # Mounts DurabilityDashboard
├── DurabilityDashboard.jsx  # Main application (~4,100 lines)
├── index.css                 # Imported global/reset styles
└── lib/
    ├── rosterParse.js        # Pure roster parsing and validation helpers
    ├── rosterParse.test.js   # Vitest helper coverage
    ├── rosterSession.js      # Pure roster upload session reducer
    ├── rosterSession.test.js # Vitest reducer coverage
    └── supabase.js           # Supabase client
```

The live entry path is `main.jsx → App.jsx → DurabilityDashboard.jsx`. Dashboard navigation remains state-based; `BrowserRouter` is only a shell wrapper and there are no dashboard route definitions.

## Architecture: `DurabilityDashboard.jsx`

Keep dashboard logic in this single file while the product is in active iteration. Its high-level order is:

1. Imports and fallback/demo data
2. Design tokens, status tokens, and helpers
3. Supabase hooks
4. Assessment and athlete views
5. Program, team, builder, library, and upload views
6. Roster upload state/UI (`RosterUploadView`; pure helpers live in `src/lib/rosterParse.js`, session state in `src/lib/rosterSession.js`)
7. Analytics, progress, sessions, and TV display
8. Team-management views
9. Authentication and the root `App` shell

### Data hooks

- `useAthletes(organizationId)` — loads organization athlete profiles, injuries, teams, assessment counts, and recent durability scores. Returns `{ athletes, loading, reload }`.
- `useAthleteAssessments(athleteId)` — lazily loads recent assessment results, exercise reps, and exercise summaries. Returns `{ assessments, exercises, loading, reload }`.
- `useTeams(organizationId)` — derives teams scoped to the selected organization. Returns `{ teams, setTeams }`.
- `useSignInOrganizations()` — loads the public organization picker through `list_organizations_for_signin`. Returns `{ orgs, loading, error, reload }`.
- `useAuth()` — owns Supabase session state, organization-admin access checks, password/OTP sign-in, and sign-out.
- `useMovements()` — combines `movements` and `movement_content` for the movement library.

### Main components, in file order

- Assessment/athlete: `Spark`, `Ring`, `AngleRow`, `MovCard`, `AssessmentDetail`, `AssessmentsTab`, `OverviewTab`, `AthleteDetail`, `AthleteList`, `OrgEmptyPanel`
- Programs/library/uploads: `ProgramsTab`, `TeamsView`, `BuilderView`, `VideoCard`, `LibraryView`, `UploadsView`
- Roster: `RosterUploadView`
- Analytics/sessions: `AnalyticsTab`, `ProgressTab`, `BuilderModal`, `SendModal`, `WorkoutLibraryView`, `SessionsTab`, `TVDisplay`
- Team management: `TeamRoster`, `AllAthletesPanel`, `TeamsPage`
- Shell/auth: `LoginScreen`, `App`

### Data constants

Keep new constants near related existing constants. Major groups include `FALLBACK_DB`, `ANGLE_LABELS`, `TEAMS_DATA`, `BLOCK_LIBRARY`, `TEAM_INSIGHTS`, `MOVEMENT_LIBRARY`, roster field/status constants, `ANALYTICS_DATA`, `BLOCK_MOVEMENTS_DETAIL`, and `SESSIONS_DATA`.

## Authentication and Organization Scoping

- `useAuth()` gates the dashboard. Unauthenticated users see `LoginScreen`.
- `LoginScreen` supports password sign-in and email OTP, with an organization picker populated by the `list_organizations_for_signin` RPC.
- Portal access requires a profile with `account_type === "organization"` and an `organization_members` row whose role is `admin`.
- The selected organization id is cached in `sessionStorage["dash_org_id"]` and cleared on sign-out or denied access.
- Athlete and team hooks must remain scoped by `organization.id`. `profiles.organization_id` is the canonical athlete-organization relationship.
- `FALLBACK_DB` is demo data; do not use it to fill an empty or failed organization-scoped query.
- Preserve `PORTAL_ACCESS_MESSAGES` behavior when changing authentication.

## Design System

`C` is the source of truth for shared application colors and radii:

```js
const C = {
  bg: "#f5f5f2",
  surface: "#ffffff",
  border: "rgba(0,0,0,0.07)",
  lime: "#c8e64e",
  limeXl: "#eaf5a8",
  limeDim: "#b5d43b",
  ink: "#18181b",
  sub: "#71717a",
  muted: "#a1a1aa",
  radius: "18px",
  radiusSm: "10px",
};
```

- Use `C.*` in JSX instead of adding hardcoded shared colors. Score/status colors belong in `sc()`, `sf()`, or `ST`.
- Existing helpers include `sc()`, `sf()`, `pct()`, `fmt()`, `fmtT()`, `dAgo()`, `avg()`, and `status()`.
- `ST` maps assessment states (`improving`, `declining`, `at-risk`, `stable`, `excellent`, `pending`) to labels and colors.
- Follow the existing inline-style approach.
- No emoji and no icon libraries. Use inline SVGs consistent with nearby icons.
- For UI work, read `UI-GUIDE.md` — full view map, de-facto style recipes, and the visual-inconsistency punch list.

## Supabase

### Client

`src/lib/supabase.js` requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` and fails closed when either is missing. Configure the intended local or hosted project explicitly before starting or building the dashboard. The anon key is browser-visible and is not a service-role secret.

### Tables and services used by the dashboard

- Identity/organization: `profiles`, `organizations`, `organization_members`
- Teams: `teams`, `team_members`
- Assessments: `assessments`, `assessment_results`, `assessment_exercise_reps`, `assessment_exercise_data`
- Injuries: `profile_injuries`, `injuries`
- Movement library: `movements`, `movement_content`
- Public organization picker RPC: `list_organizations_for_signin`
- Roster import Edge Function: `roster-upload`

Related program schema includes `programs → program_weeks → program_workouts → program_workout_blocks`, `movement_blocks → movement_block_items → movements`, `user_programs`, and `uploaded_workouts`.

### Important schema details

- Assessments link to profiles through `profile_id`, not `user_id`.
- `assessment_results` stores scores in direct columns, not body-region rows.
- `assessment_exercise_reps` uses `overall_score`, not `score`.
- Injuries use the `profile_injuries → injuries` junction, not a profile column.
- Organization athletes have `account_type === "organization"`, `organization_role === "user"`, and the matching `profiles.organization_id`.
- Organization admins are authorized through `organization_members.role === "admin"`.
- Never put a Supabase service-role key in browser code.

## Roster Upload

`RosterUploadView` accepts CSV/XLS/XLSX files through SheetJS or lets an administrator enter several people manually. Both entry paths produce the same roster row model, validate rows, dry-run imports, then invoke the `roster-upload` Edge Function in chunks of 40. Manual entry requires a full name and email and defaults the role to `user` (role is edited per row). Grade, DOB, and team are optional. DOB is normalized to ISO from common spreadsheet formats; grade remains free text (max 24 characters); a team comes from each row's Team field (there is no batch team dropdown). The server confirms that team assignments stay inside the target organization and creates named teams only inside that organization. The error review can remove every problem row at once or recheck all corrected rows. The picker also offers a downloadable CSV template with the recognized headers. There is no manual column-mapping UI for uploaded files: if `Email` plus a name column cannot be recognized, the upload fails with an actionable error telling the admin to rename the spreadsheet headers. Files without a `Role` column import every row as `user`. Results render as three tinted-header section cards with count pills, fronted by clickable jump chips for Needs attention, Will be created, and Already in organization.

The roster uses a full-name-only model while retaining legacy first/last-name spreadsheet columns. No schema migration is involved:

- `profiles.first_name` stores the first full-name token.
- `profiles.last_name` stores the remainder of the full name and may be empty.
- The first full-name token becomes `first_name` and the remainder becomes `last_name`; `"Last, First"` input remains supported.
- A single-token name is valid with an empty `last_name`.
- Existing first-name and last-name spreadsheet columns remain supported for backward compatibility.
- This intentionally means a name such as `Aung San` is stored as `Aung` / `San`. It displays correctly and the Edge Function's display-name fallback permits differently partitioned existing accounts to attach. True partition fidelity requires the deferred schema migration.

The pure roster helpers are extracted into `src/lib/rosterParse.js`, and the roster session reducer into `src/lib/rosterSession.js`, so Vitest can exercise them without importing the side-effect-heavy dashboard module. These are the two approved exceptions to the single-file dashboard rule. Preserve:

- `normalizeRosterHeader`
- `normalizeRosterDob(value)`
- `splitRosterFullName(value)`
- `detectRosterHeaderRow`
- `autoMapRosterColumns`
- `rosterCell`
- `buildManualRosterRow(values, rowNumber)`
- `buildRosterTemplateCsv()`
- `buildRosterRows`
- `validateRosterRows(rows, existingResults)`
- `stampResultIds(results, rows)`
- `rosterSessionReducer(state, action)` and `initialRosterSession`

### Roster session identity model

Each roster row gets a stable client `id` at construction (`row-N` for file rows, `manual-N` for manual entries) that is never rewritten once the row enters state. Server results identify themselves by spreadsheet `row` number on the wire; `stampResultIds(results, rows)` joins each response back to the rows that were sent in that request and stamps the row's `id` onto every result before it enters state (the reducer's `RECEIVE_RESULTS` enforces this; unmatched results get an `orphan-…` id). Every result↔row join is `result.id === row.id` — never row number or email. The request payload also carries `id` as an ignored passthrough for forward compatibility; the Edge Function tolerates unknown row fields. Needs-attention membership is derived (client-invalid, server-error by id, or `row.editedSinceCheck` and not resolved) — there is no sticky error-id state. When touching these joins, stamp against the rows that were sent on the wire, not later-edited live rows, and do not reintroduce row-number/email fallback matching.

Roster rows carry `full_name` alongside the derived `first_name`/`last_name`, `date_of_birth`, `grade`, and `team`; the error editor edits the full name and re-derives the stored parts. `validateRosterRows(rows, existingResults)` also prevents an edited email from colliding with another file row or an existing result from the current upload session, and rejects malformed/future DOBs. An actual import can invite or attach accounts and safely assign a team. New users receive a one-time invitation code and must choose a password in the iOS app; no plaintext or temporary password is returned. Treat changes to this flow, team RLS, roster RPCs, and Edge Function service-role behavior as auth/security-relevant.

## State Architecture

Root `App` state includes:

- Supabase session, profile, organization, and auth actions from `useAuth()`
- Organization-scoped `athletes` and `teams`
- `nav`, athlete list/detail selection, and `savedWorkouts`

Navigation is local state, not React Router routes. `RosterUploadView` stays mounted inside a hidden shell when another navigation item is active so an in-progress roster session survives navigation; signing out still unmounts the authenticated app and clears it. Clicking the Roster nav item while it is already active remounts the view (via a `key` bump) to restart the flow at the picker, mirroring how the Athletes item resets to the list view. Roster session truth (step, rows, results, error, recheck/recently-moved state) lives in `useReducer(rosterSessionReducer, initialRosterSession)`; UI-ephemeral roster state (drag hover, uploading flag, batch progress, scroll refs) stays in component `useState`/`useRef`. Other important nested state includes builder/send modal targets, team drag/drop state, and session drill-down state.

## Development Guardrails

### Before editing

- Read the component or feature end-to-end before changing it; do not infer behavior from its name.
- Search for existing hooks, helpers, and patterns before adding new logic.
- Ask before adding a dependency. Most needs are covered by React, Recharts, SheetJS, and Supabase.
- Check git history or comments before removing code that may encode an edge case.

### Components, state, and hooks

- Use function components and hooks, except for the settled `ErrorBoundary` class in `main.jsx`.
- Keep components in `DurabilityDashboard.jsx` during active iteration.
- Default to local state. Do not add a global state library without an explicit architectural decision.
- Compute derived values during render; do not duplicate server data into drifting local state.
- Follow the Rules of Hooks and keep effect dependencies correct.
- Clean up subscriptions, timers, listeners, and object URLs.
- Preserve component props, exported helper signatures, and hook return shapes unless the task explicitly changes them.
- When consolidating similar code, verify all call sites really share the same behavior.

### Scope and reviewability

- Do not mix a behavior change with an unrelated refactor.
- Do not expand scope into nearby renaming, restyling, or cleanup.
- Delete dead code instead of commenting it out.
- Do not leave `console.log` debugging in committed code; intentional `console.error` handling is acceptable.
- You are responsible for every AI-generated line. Verify it against existing behavior and edge cases.
- Auth, RLS, roster creation, and dependency/config changes require especially careful review.

### Accessibility and performance

- Use semantic interactive elements (`button`, `a`, `input`, `select`) rather than clickable `div` elements.
- Give images useful `alt` text, or `alt=""` when decorative.
- Associate labels with new form inputs and preserve visible keyboard focus.
- Do not add memoization preemptively; use it only for demonstrated or clearly expensive work.
- Run independent Supabase requests in parallel where practical and avoid request loops/waterfalls.

## Verification

Vitest covers the pure roster parser/validator and the roster session reducer. `npm test` and `npm run build` are the automated gates.

For every change:

1. Run `npm test`.
2. Run `npm run build`.
3. Run `npm run dev` and manually smoke-test the touched view.
4. For auth/data changes, test loading, empty, error, and organization-scoping behavior.
5. For roster changes, test valid rows plus malformed email, duplicate, missing-name, invalid-role, and server-error paths.

Available commands:

```bash
npm run dev
npm test
npm run build
npm run preview
```

## When Making Changes

1. Make dashboard feature changes in `src/DurabilityDashboard.jsx`; keep pure roster parsing/validation helpers in `src/lib/rosterParse.js` and the roster session reducer in `src/lib/rosterSession.js` (the two approved exceptions).
2. Keep new dashboard components in the same file.
3. Add constants near related constants.
4. Reuse `C`, `ST`, and existing helpers.
5. Run the build and a manual smoke check before committing.
6. Use an appropriate conventional commit prefix (`feat:`, `fix:`, `docs:`, `chore:`).

## What Not to Do

- Do not split dashboard components out of `DurabilityDashboard.jsx` during active iteration. Pure roster parsing/validation helpers remain in `src/lib/rosterParse.js` and the roster session reducer in `src/lib/rosterSession.js` (the two approved exceptions).
- Do not add Tailwind, CSS modules, or an icon library.
- Do not use emoji in the UI.
- Do not add route-based navigation inside the dashboard.
- Treat `main.jsx` as settled shell code (`ErrorBoundary` + `BrowserRouter`); change it only when the shell itself requires work.
- Do not regenerate or casually modify `FALLBACK_DB`.
- Do not use the fallback data for organization-scoped production views.
- Do not commit `dist/`, credentials, temporary roster exports, or local test fixtures.

## Keep This Guide Current

Update this file in the same change whenever the project adds or removes a major component, hook, dependency, Supabase table/RPC/Edge Function, auth rule, or verification command. Stale guidance is more harmful than missing guidance.
