# Program Building & Distribution — Schema Verification Brief

**One page. Plain language.** · 2026-07-22
**Full detail:** [`program-building-live-schema-verification.md`](./program-building-live-schema-verification.md)

---

## Bottom line

The live database does its **current** job fine — an AI generates one personalized program per athlete. But it was **not built** for what this project needs: coaches authoring programs, scoping them to their own gym, and importing programs from TrueCoach.

There are **three foundational gaps** and **one security issue** to resolve before any real gym's data goes in. And the old architecture doc is materially out of date, so we should not plan against it.

**Verdict:** green light to *design* the changes; do **not** build the coach/import features on the schema as it stands today.

---

## The three foundational gaps

**1. Programs have no owner.**
Nothing in the database ties a program to a coach or an organization — a program just floats there, readable by everyone. For a coaching product you need "this program belongs to Coach Tim's gym." That column and those ownership rules don't exist yet.

**2. Editing a program silently rewrites the past.**
When an athlete gets a program, the app keeps a *live link* to the original instead of a frozen copy. So if a coach later edits (or deletes) a workout, it changes what the athlete "already did" last month. History isn't protected — and deleting a template can wipe an athlete's completed records outright.

**3. Prescriptions can't hold real coaching detail.**
Today we can store sets, reps, duration, rest, and weight — and nothing else. No tempo, RPE targets, %-of-max load, per-side work, supersets/circuits, rest days, or free-text notes. TrueCoach programs use all of those, so importing them as-is would lose information.

---

## Must fix first: security

The coach dashboard connects with the "anybody" key and several rules are set to *always allow*. In practice that means **the dashboard can currently read and change any athlete's data across any organization** — including coach emails. Proper org-scoping *was* built for some tables, but these wide-open rules sit next to it and override it. This has to be closed before pilot data is loaded.

---

## Also worth knowing

- **The architecture doc is stale** (dated Nov 2025): wrong on program structure, several column types, which views exist, and the security posture. It should be trimmed to the "why" and regenerated for the mechanical parts.
- **Set-level athlete logging doesn't really exist** — the tables for it are empty, and there's no per-set data anywhere.
- **"Coaches" are a disconnected list** — a separate table with no link to real user accounts, so coach identity can't drive the security rules.

---

## What this means for the project

This verification was the go/no-go gate the Phase 0 plan was waiting on. It confirms the *idea* is sound (the table shapes are a reasonable starting skeleton) but the *foundation needs work first*: add program ownership, freeze history when a program is assigned, richen how prescriptions are stored, and close the security holes.

None of that is huge in data terms — it's schema and rules work, not storage. The next decision is sequencing: which of those four to tackle first for a pilot. See the full report's §8 for the recommended options.
