# Durability Coaching Dashboard

React + Vite administration dashboard for the Durability iOS app. Organization
administrators can manage athletes and teams, import TrueCoach programs, build
multi-week calendars, publish frozen program copies, and assign them to
athletes.

The program builder is currently a **local vertical slice**. Its database
tables and RPCs are installed by the sibling `DurabilityPilot` repository; they
have not been deployed to production.

## Prerequisites

- Node.js 22 and npm (`.nvmrc` pins the supported major; the current test stack requires Node 20.19+)
- Docker Desktop, running
- Supabase CLI
- PostgreSQL command-line tools (`psql` and `pg_dump`)
- The sibling repositories checked out beside each other:

```text
durability/
├── durability-dashboard/
└── DurabilityPilot/
```

## Full local setup

The backend bootstrap rebuilds the local Supabase database. It deletes existing
local imports, drafts, programs, and test data. All database writes are local.
If its schema snapshot is missing—or `--refresh-snapshot` is supplied—it uses
production credentials only for schema-only reads before rebuilding locally.

```bash
cd ../DurabilityPilot
./supabase/local-bootstrap.sh
```

The script starts Supabase in Docker, restores the pinned production-shaped
schema, applies the roster and program overlays, creates `Test Org`, and seeds:

- Administrator: `admin@test.local` / `test-password-1234`
- Athlete: `athlete@test.local` / `test-password-1234`

Start the dashboard against that local stack:

```bash
cd ../durability-dashboard
npm ci
source ../DurabilityPilot/supabase/local/status.env
VITE_SUPABASE_URL="$API_URL" VITE_SUPABASE_ANON_KEY="$ANON_KEY" npm run dev
```

Open the Vite URL printed in the terminal and sign in as the seeded
administrator.

### Required bootstrap artifacts

`supabase/local-bootstrap.sh` expects these files in `DurabilityPilot`:

```text
supabase/local/prod_schema_snapshot.sql
supabase/local/auth_user_triggers.sql
```

They are intentionally ignored by Git. A successor therefore needs either:

1. a secure handoff of those schema-only files; or
2. production read credentials in `supabase/remote.env`, followed by:

```bash
./supabase/local-bootstrap.sh --refresh-snapshot
```

The refresh option performs schema-only reads from production and then resets
only the local Docker database.

## Importing Tim's TrueCoach corpus

The complete TrueCoach corpus is private source data and is not committed to
this repository. Obtain `truecoach-corpus.json` through the project handoff,
then use **Programs → Imported Programs → Import TrueCoach JSON**.

The importer validates the entire corpus before writing any program. A clean
local import currently contains 48 programs. Existing imports with the same
source identity are idempotent; changed source content requires an intentional
delete and reimport.

Capture and parsing utilities are documented in
[`scripts/README.md`](scripts/README.md).

## Verification

Dashboard:

```bash
npm test
npm run build
```

Backend import and builder contracts:

```bash
cd ../DurabilityPilot
source supabase/local/local-test.env
npx -y deno test --allow-net --allow-env --allow-read \
  supabase/functions/program-import/test/
npx -y deno test --allow-net --allow-env --allow-read --allow-run=psql \
  supabase/functions/program-builder/test/
```

Current source contains 289 dashboard tests, 6 import integration tests, and 33
builder integration tests. The dashboard suite/build and backend test
type-checking were verified on 2026-08-23; run the Deno integration suites after
applying the edited overlays to a disposable local database.

## Production boundary

Do not apply the files under `DurabilityPilot/supabase/local/` directly to
production. They are local overlays, not forward-only migrations, and the
calendar overlay intentionally clears local drafts when reapplied. Production
deployment requires reviewed migration files, a staging rehearsal, and a
pilot-org smoke test.

Start with [`STEPH_HANDOFF.md`](STEPH_HANDOFF.md) for the cross-repository
status, production blockers, reading order, and transfer checklist. The deep
backend contract lives in
`DurabilityPilot/PROGRAM_CALENDAR_BUILDER_CLAUDE_HANDOFF.md`.

## Application configuration

The dashboard requires:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

The anon key is browser-visible by design. Never put a Supabase service-role
key in the dashboard or any other client bundle.

## Main technologies

- React 18
- Vite 5
- Supabase
- SheetJS
- Recharts
- Vitest
