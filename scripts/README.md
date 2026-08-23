# TrueCoach capture and corpus utilities

These scripts produce the JSON consumed by **Programs → Imported Programs →
Import TrueCoach JSON**. TrueCoach exports contain private coaching content.
Keep them outside Git and transfer them only through an approved private
channel.

## Recommended: direct browser export

1. Sign in to `https://app.truecoach.co/` as the authorized trainer.
2. Open Chrome DevTools → Console.
3. Paste and run the complete contents of `truecoach-browser-export.js`.
4. Keep the downloaded `truecoach-program-export-YYYY-MM-DD.json` private.

The script uses the signed-in browser session for read-only `GET` requests. It
does not extract or save cookies or authentication tokens. It downloads the
programs, their referenced workouts and workout items, and the exercise
library into one corpus.

## Parse HAR files or merge captures

Use the parser when the source is one or more HAR files or existing corpus
exports:

```bash
node scripts/parse-truecoach-captures.mjs \
  --out /private/tmp/truecoach-handoff \
  /path/to/capture.har
```

Multiple HAR/corpus inputs may be listed after the output directory. The parser
writes files with owner-only permissions:

```text
/private/tmp/truecoach-handoff/
├── manifest.json
├── truecoach-corpus.json
├── programs-ready/
└── programs-incomplete/
```

It exits with status `2` when the combined corpus is incomplete. Do not import
an incomplete corpus just to bypass that failure; capture the missing workouts
and rerun the parser.

## Legacy UI sweep

For a TrueCoach UI capture rather than the direct API export:

1. Run `truecoach-browser-capture.js` in the signed-in TrueCoach console.
2. Run `truecoach-browser-sweep.js` and then `__runTrueCoachCapture()`.
3. Run `__downloadTrueCoachCapture()` to download the captured data.
4. Pass that export to `parse-truecoach-captures.mjs`.

The sweep visits every visible program through TrueCoach's own UI. It can take
several minutes and visibly navigates the tab while running.

## Handoff verification

Before transferring a corpus:

- Confirm `manifest.json` reports `complete: true` when using the parser.
- Record the SHA-256 checksum of `truecoach-corpus.json`.
- Import it into a freshly bootstrapped local database.
- Confirm the dashboard reports 48 programs and no write failures.
- Never commit HAR, capture, or corpus files to the repository.
