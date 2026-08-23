#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import {
  extractTrueCoachCorpusFromHars,
  mergeTrueCoachCorpora,
  splitTrueCoachCorpus,
  validateTrueCoachCorpus,
} from "../src/features/programs/import/assembleTrueCoachCorpus.js";

function usage() {
  console.error("Usage: node scripts/parse-truecoach-captures.mjs --out <directory> <capture.har|export.json> [...]");
}

function safeName(value) {
  return String(value || "program")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 80) || "program";
}

function parseArgs(argv) {
  const args = [...argv];
  const outIndex = args.indexOf("--out");
  if (outIndex < 0 || !args[outIndex + 1]) return null;
  const out = args[outIndex + 1];
  args.splice(outIndex, 2);
  return args.length ? { out, inputs: args } : null;
}

async function readInput(path) {
  const value = JSON.parse(await readFile(path, "utf8"));
  if (Array.isArray(value?.log?.entries)) {
    return { type: "har", value };
  }
  if (Array.isArray(value?.programs) && Array.isArray(value?.workouts)) {
    return { type: "corpus", value };
  }
  throw new Error(`${basename(path)} is neither a HAR nor a TrueCoach corpus export.`);
}

const parsed = parseArgs(process.argv.slice(2));
if (!parsed) {
  usage();
  process.exit(1);
}

const inputs = [];
for (const input of parsed.inputs) inputs.push(await readInput(input));

const hars = inputs.filter((input) => input.type === "har").map((input) => input.value);
const corpora = inputs.filter((input) => input.type === "corpus").map((input) => input.value);
if (hars.length) corpora.unshift(extractTrueCoachCorpusFromHars(hars));
const corpus = mergeTrueCoachCorpora(corpora);
const report = validateTrueCoachCorpus(corpus);
const split = splitTrueCoachCorpus(corpus);
const ready = split.filter((entry) => entry.coverage.complete);
const incomplete = split.filter((entry) => !entry.coverage.complete);

await mkdir(parsed.out, { recursive: true });
await mkdir(join(parsed.out, "programs-ready"), { recursive: true });
await mkdir(join(parsed.out, "programs-incomplete"), { recursive: true });
await writeFile(join(parsed.out, "manifest.json"), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
await writeFile(join(parsed.out, "truecoach-corpus.json"), `${JSON.stringify(corpus, null, 2)}\n`, { mode: 0o600 });

for (const entry of split) {
  const program = entry.source.program || {};
  const filename = `${safeName(program.name)}-${program.id}.json`;
  const directory = entry.coverage.complete ? "programs-ready" : "programs-incomplete";
  await writeFile(join(parsed.out, directory, filename), `${JSON.stringify(entry.source, null, 2)}\n`, { mode: 0o600 });
}

console.log(JSON.stringify({
  output_directory: parsed.out,
  complete: report.complete,
  counts: report.counts,
  ready_programs: ready.length,
  incomplete_programs: incomplete.length,
  missing_workouts: report.missing_workout_ids.length,
  conflicting_resources: report.conflicts.length,
  timeline_repairs: report.timeline_repairs.length,
}, null, 2));

if (!report.complete) process.exitCode = 2;
