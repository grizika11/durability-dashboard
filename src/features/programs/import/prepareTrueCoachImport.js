import {
  splitTrueCoachCorpus,
  validateTrueCoachCorpus,
} from "./assembleTrueCoachCorpus";
import { translateTrueCoachProgram } from "./translateTrueCoachProgram";

function isPlainObject(value) {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function sourceId(value) {
  return value == null ? "" : String(value);
}

function warningIssues(issues) {
  return (issues || []).filter((issue) => issue.severity === "warning");
}

function errorIssues(issues) {
  return (issues || []).filter((issue) => issue.severity === "error");
}

function unsupportedDocumentError() {
  return new Error(
    "Unsupported TrueCoach JSON: expected a single-program document ({ program, workouts }) or a corpus ({ programs, workouts, workout_items }).",
  );
}

function firstExample(values, render) {
  if (!values.length) return null;
  return render(values[0]);
}

function rejectCorpus(report) {
  const problems = [];

  if (report.missing_workout_ids.length) {
    problems.push(
      `${report.missing_workout_ids.length} missing referenced workout(s) (e.g. ${report.missing_workout_ids[0]})`,
    );
  }
  if (report.orphan_workout_item_ids.length) {
    problems.push(
      `${report.orphan_workout_item_ids.length} orphan workout item(s) (e.g. ${report.orphan_workout_item_ids[0]})`,
    );
  }
  if (report.conflicts.length) {
    const conflict = report.conflicts[0];
    problems.push(
      `${report.conflicts.length} resource conflict(s) (e.g. ${conflict.type} ${conflict.id})`,
    );
  }
  if (report.incomplete_programs.length) {
    const program = report.incomplete_programs[0];
    problems.push(
      `${report.incomplete_programs.length} incomplete program(s) (e.g. ${program.name || program.program_id})`,
    );
  }
  if (report.missing_exercise_ids.length) {
    problems.push(
      `${report.missing_exercise_ids.length} missing referenced exercise definition(s) (e.g. ${report.missing_exercise_ids[0]})`,
    );
  }
  if (!report.complete && !problems.length) {
    problems.push("corpus is incomplete");
  }

  if (!problems.length) return;
  throw new Error(`TrueCoach corpus rejected: ${problems.join("; ")}.`);
}

function identityValue(value) {
  return String(value ?? "").trim();
}

function rejectCanonicalErrors(prepared) {
  const blocked = prepared.find((entry) => errorIssues(entry.canonical.issues).length);
  if (!blocked) return;

  const errors = errorIssues(blocked.canonical.issues);
  const name = blocked.name || "Untitled program";
  const example = firstExample(errors, (issue) => issue.message) || "unknown error";
  throw new Error(
    `Import blocked: ${name} has ${errors.length} parse error${errors.length === 1 ? "" : "s"} (e.g. ${example}).`,
  );
}

function rejectInvalidIdentities(kind, entries) {
  if (kind === "corpus" && entries.length === 0) {
    throw new Error("TrueCoach corpus rejected: the corpus contains no programs.");
  }

  const missingId = entries.find((entry) => !identityValue(entry.sourceProgramId));
  if (missingId) {
    const name = identityValue(missingId.name) || "Untitled program";
    throw new Error(`Import blocked: ${name} is missing a source program ID.`);
  }

  const missingName = entries.find((entry) => !identityValue(entry.name));
  if (missingName) {
    throw new Error(
      `Import blocked: program ${missingName.sourceProgramId} is missing a name.`,
    );
  }

  const seen = new Map();
  for (const entry of entries) {
    const id = identityValue(entry.sourceProgramId);
    if (seen.has(id)) {
      throw new Error(
        `Import blocked: duplicate source program ID ${id} (e.g. ${seen.get(id)} and ${entry.name}).`,
      );
    }
    seen.set(id, entry.name);
  }
}

function prepareEntry(source) {
  const canonical = translateTrueCoachProgram(source);
  const program = source?.program || {};
  return {
    sourceProgramId: identityValue(
      canonical.source?.program_id || sourceId(program.id),
    ) || null,
    name: identityValue(canonical.program?.name || program.name),
    canonical,
    warningCount: warningIssues(canonical.issues).length,
  };
}

function prepareSources(kind, sources, corpusReport) {
  const entries = sources.map(prepareEntry);
  rejectInvalidIdentities(kind, entries);
  rejectCanonicalErrors(entries);
  return {
    kind,
    entries,
    warningCount: entries.reduce((sum, entry) => sum + entry.warningCount, 0),
    corpusReport,
  };
}

function prepareSingleProgram(document) {
  return prepareSources("single", [document], null);
}

function prepareCorpus(document) {
  if (!document.programs.length) {
    throw new Error("TrueCoach corpus rejected: the corpus contains no programs.");
  }
  const corpusReport = validateTrueCoachCorpus(document);
  rejectCorpus(corpusReport);
  const sources = splitTrueCoachCorpus(document).map((part) => part.source);
  return prepareSources("corpus", sources, corpusReport);
}

/**
 * Classify a TrueCoach JSON document, split a corpus if needed, and translate
 * every program before any database write. Does not mutate the input.
 */
export function prepareTrueCoachImportDocument(document) {
  if (!isPlainObject(document)) {
    throw unsupportedDocumentError();
  }

  if (Array.isArray(document.programs)) {
    return prepareCorpus(document);
  }

  if (isPlainObject(document.program) && Array.isArray(document.workouts)) {
    return prepareSingleProgram(document);
  }

  throw unsupportedDocumentError();
}
