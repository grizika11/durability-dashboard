# Durability Dashboard — UI Guide

Standing context for UI-adjustment sessions. Read this before visual work; CLAUDE.md covers architecture/data — this file covers what the app *looks like*, the style values actually in use, and the known visual rough edges. Line numbers are approximate anchors (the file is under active iteration); search by component name when they drift.

## 1. How to do UI work in this repo

- **Screenshots beat descriptions.** Paste screenshots directly into the prompt (annotate in Preview first — a red circle beats three sentences). Work one region per round: "the error card," not "the Roster screen."
- **Claude can look for itself.** With `npm run dev` running, Claude can drive and screenshot the app to verify a change — ask for a screenshot of the result rather than describing back what changed.
- **Mockup-first for redesigns.** For anything bigger than a tweak, have Claude produce a static HTML artifact mockup, iterate on that in the browser, then apply the winner to the real component.
- **Reference-point language works.** "Make X look like the summary chips" / "match the AthleteList rows" — Claude knows every component and recipe below.
- **Gates before commit:** `npm test` · `npm run build` · dev-server smoke of the touched view.

## 2. App shell & view map

Font: `'DM Sans', system-ui, sans-serif` (set at App shell, LoginScreen, TVDisplay; inherited elsewhere).

**Shell (`App`)**: two-column flex. Fixed 232px sidebar (`C.surface`, right border): lime logo square + wordmark, muted "Coach" label, 6 nav buttons (Athletes, Roster, Teams, Programs, Analytics, Sessions — active gets `C.limeXl` bg), user card pinned to bottom with sign-out. Main area `flex:1, overflow:auto, padding:30`.

Data provenance matters for UI work — **do not "fix" STATIC views expecting live data**:

| View | Data | Layout in one breath |
|---|---|---|
| `LoginScreen` | LIVE | Centered 340px card on `C.bg`: logo, org picker, password / email-OTP forms, method toggle |
| `AthleteList` | LIVE | h1 + 4-up stat cards, search + 2 filter selects, one bordered card as row list (avatar, name, status pill, score, `Spark`, chevron) |
| `AthleteDetail` | LIVE | Back button, hero card (60px avatar, name, Refresh, `Ring`), segmented tab switcher → 3 tabs |
| — `OverviewTab` | LIVE | Hero grid (`Ring` 108, score + super-metric bars, `Spark`), Body Regions track bars, orange-left-border "Coach Focus" card |
| — `AssessmentsTab` | LIVE (FALLBACK_DB if empty) | Timeline list: rail dot + connector, clickable cards → `AssessmentDetail` (summary card + `MovCard` accordions) |
| — `ProgressTab` | **STATIC** (hardcoded regions/injuries keyed to demo IDs; only score history is real) | 3-up stat tiles, LineChart + region-vs-team bars, injury list |
| `RosterUploadView` | LIVE (edge function) | State persists across nav switches; dashed drop zone → results: clickable jump chips, tinted-header section cards with count pills, Created table, Already-in-system list, Errors editor with inline inputs + recheck |
| `TeamsPage` | LIVE | `280px 1fr` grid: team cards w/ drag-drop + create form, right panel = `TeamRoster` or `AllAthletesPanel`, toast bottom-right |
| `ProgramsTab` | shell | 5-item segmented switcher for the below |
| — `TeamsView` | LIVE roster, static insights | `1fr 340px`: accordion team cards w/ Build+Send buttons, sticky insight panel (empty when org-scoped) |
| — `BuilderView` | STATIC block library | `280px 1fr`: draggable block library, dashed canvas, own inline Send modal (fake send) |
| — `WorkoutLibraryView` | in-memory only | auto-fill 300px card grid; Send/Open buttons **non-functional** |
| — `LibraryView` | LIVE (`useMovements`) | auto-fill 200px grid of `VideoCard`s + body-area filter chips |
| — `UploadsView` | **FAKE** (`setTimeout` parse, hardcoded results) | Text/Photo/Excel tabs, paste-vs-results split, dashed drop zones |
| `AnalyticsTab` | LIVE when org-scoped (built from athletes), else static | 4-up stats, 2×2 chart grid: score trend line, region bars, trajectory `Spark`s, injury heatmap |
| `SessionsTab` | STATIC seed (`SESSIONS_DATA`; org-scoped starts empty) | Filter control + Schedule button, accordion session rows → block/movement tables, "Cast" → TVDisplay |
| `TVDisplay` | from session passed in | Full-screen fixed dark `#0a0a0a` cast mode: timer header, oversized workout tables. The only dark surface |

Empty states: shared `OrgEmptyPanel` (centered surface card, 16/700 title, 13 sub) for org-scoped views; dashed-border empties for upload/library surfaces.

## 3. De-facto design system (values as used)

Tokens (`C`, ~L93): `bg #f5f5f2` · `surface #fff` · `border rgba(0,0,0,0.07)` · `lime #c8e64e` · `limeXl #eaf5a8` · `limeDim #b5d43b` · `ink #18181b` · `sub #71717a` · `muted #a1a1aa` · `radius "18px"` · `radiusSm "10px"`. Score colors via `sc(s)` (≥85 `#16a34a`, ≥70 `#65a30d`, ≥55 `#ca8a04`, ≥40 `#ea580c`, else `#dc2626`); `sf(s)` = same at 8% alpha; status pills via `ST`.

**Type scale (size → role):** 28 page h1 · 30–32 big stat numbers · 22 detail name/list score · 20 dates/modal headers · 18 section names · 15–16 card titles · 14 body/nav/inputs · 13 body copy · 12 secondary/chips · 11 small labels · 10 micro uppercase labels · 9 smallest tag chips. **Weights:** 800 dominant emphasis, 700 labels/badges, 600 medium body, 500 nav; 900 only TVDisplay/login logo.

**Uppercase label recipe** (~40 uses): `fontSize:10-12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:".06em"`.

**Cards:** `C.surface` + `1px solid C.border` + `C.radius`; padding tiers `18px 20px` (stat) / `20px 22px` (chart) / `22-24px 28px` (hero). Inner/nested cards use `C.radiusSm`.

**Buttons** (all re-declare `fontFamily:"inherit"`):
- Primary: `background:C.lime, color:C.ink, border:none, radius 8-9, padding ~9px 15px, weight 700-800`; disabled → `C.bg`/`C.muted`.
- Secondary: `background:C.bg or C.surface, color:C.sub, 1px C.border, weight 600`.
- Accent: `background:C.limeXl, color:C.ink` (Refresh, Save).
- Dark: `background:C.ink, color:#fff` (Create team, Cast).

**Pills vs tags:** status pills `borderRadius:999, padding 3-4px 10-11px`, colors from `ST`; tag chips (teams/injuries/blocks) `radius 4-6, padding 1-2px 5-7px, 9-10px/600-700`.

**Segmented control** (tabs, filters — 5+ instances): flex `gap:2`, `C.surface` or `C.bg`, `radiusSm`, `padding:4`, border, `width:fit-content`; active button = `C.lime` + `C.ink`.

**Common grids:** stats `repeat(4,1fr)` gap12 · charts `1fr 1fr` gap16 · Teams/Builder `280px 1fr` · TeamsView `1fr 340px` · card walls `repeat(auto-fill,minmax(200-300px,1fr))`.

**Modal:** fixed overlay `rgba(0,0,0,.4-.5)` centered, panel `C.surface`, `C.radius`, `28px 32px`, width 440–480, shadow `0 8px 48px rgba(0,0,0,.18)`. (BuilderModal is the deliberate outlier: 90vw/960, 85vh, `C.bg`.) **Toast:** fixed bottom-right 24, `C.ink` bg, white 13/600, `radiusSm`, `fadeIn` keyframe.

**Icons:** inline SVG only, `viewBox="0 0 24 24"`, `fill:none`. Sizes 11–12 inline chevrons, 14 row actions, 17 nav, 18 section headers, 32–40 empty states. strokeWidth 2 default, 2.5 chevrons, 1.5–1.7 illustrations. Chevron: `<polyline points="6 9 12 15 18 9"/>`. Custom primitives: `Spark` (polyline sparkline + endpoint dot, sized per call 56×20 → 100×22) and `Ring` (score donut, center number `size*.26`).

**Charts (recharts):** `ResponsiveContainer` height 200 (Analytics) / 180 (Progress); grid `strokeDasharray:"3 3", stroke:C.border`; ticks `fontSize:10, fill:C.muted`; tooltip `borderRadius:8, 1px C.border, fontSize:12`; target `ReferenceLine y=70` dashed green; score domain `[30,100]`; horizontal bars `fill:#c8e64e, radius:[0,4,4,0]`. Every chart has a "not enough data" muted fallback.

## 4. Known inconsistencies — the UI punch list

Ready-made tasks, roughly ordered by user impact. Verify anchors before editing.

1. **ProgressTab shows fake data for real athletes** (~L2684): `bodyRegions`/`injuryMap` are hardcoded literals keyed to demo IDs; only the score trend is live. Highest-impact item.
2. **Copy-paste bug** `{target?.name||target?.name}` (~L1566, BuilderView send modal) — second operand was presumably meant to be a fallback.
3. **Duplicate Builder + Send implementations**: `BuilderView` vs `BuilderModal` duplicate the library/canvas/drag logic with drifting values (sidebar 280 vs 240, chip 10 vs 9); BuilderView's inline send modal vs the `SendModal` component. Consolidation candidate.
4. **Non-functional buttons**: WorkoutLibraryView "Send to Athlete"/"Open in Builder" (~L3111), UploadsView "Save as Block"/"Open in Builder" (~L1785) have no onClick; Builder/Upload "sends" are `setTimeout` fakes.
5. **Off-token colors**: login/error red `#ef4444` (×4) instead of `sc()`'s `#dc2626`; team-tag text `#365314` (×3); equipment chips `#eff6ff`/`#1d4ed8`; inline `#16a34a`/`#dc2626` deltas bypassing `ST`; chart hexes (`#c8e64e`, `#fb923c`, `#16a34a`) hardcoded in props; duplicated `typeColors` literal (~L3062 and ~L3392).
6. **Radius drift**: hardcoded 2–13px radii alongside the two tokens (login logo 13, TV tables 12, buttons flip 6/7/8/9). Letter-spacing on the uppercase-label recipe drifts `.04em`–`.08em`.
7. **Unlabeled inputs**: AthleteList search/filters, BuilderView target select — placeholder-only, no labels (accessibility). (Roster inline edit fields fixed — they now use the uppercase-label recipe.)
8. **Score of 0 treated as "no score"**: `s?sc(s):C.muted` patterns (~L1267, L3503) — latent falsy bug.
9. **Naming collision**: nav "Roster" (real import) vs Programs → "Uploads" (fake workout parser) — users will conflate them.
10. **Misc**: `fadeIn`/`spin` keyframes each defined twice; stray empty div in TeamsView insight card (~L1334); VideoCard placeholder is a literal `"?"` glyph; Analytics/Sessions render their h1 only when org-scoped.

## 5. Hard rules (from CLAUDE.md — non-negotiable)

`C.*` tokens for shared colors (no new hardcoded hex) · score/status colors via `sc()`/`sf()`/`ST` · inline styles only (no Tailwind/CSS modules) · no emoji, no icon libraries — inline SVG matching neighbors · dashboard components stay in `DurabilityDashboard.jsx`; the roster importer lives in `src/features/roster/` + `src/pages/RosterUploadView.jsx` · `npm test` + `npm run build` before committing.
