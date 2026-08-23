import { parsePrescription } from "./parsePrescription";

function createIssue(code, severity, lineNumber, message) {
  return {
    code,
    severity,
    source_type: "circuit_line",
    source_id: String(lineNumber),
    message,
  };
}

function emptyPrescription() {
  return parsePrescription("");
}

function normalizeSelectedExercises(selectedExercises) {
  if (!Array.isArray(selectedExercises)) return [];
  return selectedExercises
    .map((exercise) => ({
      id: exercise?.id == null ? null : String(exercise.id),
      name: typeof exercise?.name === "string" ? exercise.name : "",
    }))
    .filter((exercise) => exercise.name);
}

export function normalizeCircuitName(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[*]+/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function foldPlural(normalized) {
  return normalized.replace(/\b([a-z0-9]{3,})s\b/g, "$1");
}

function isBothSides(token) {
  return token != null && /^(RL|LR)$/i.test(token);
}

function isSingleSide(token) {
  return token != null && /^(R|L)$/i.test(token);
}

/**
 * TrueCoach circuit headers that are instructions, not movements.
 * Patterns include the corpus lines: "21min AMRAP", "5 RFT" / "8 RFT" /
 * "10 RFT", "1:00 at each station:", "Max Reps in 20min".
 */
export function isProtocolOrInstructionLine(text) {
  const value = String(text ?? "").trim();
  if (!value) return true;
  if (/^\*/.test(value)) return true;
  if (/^rest\b/i.test(value)) return true;
  if (/\bamrap\b/i.test(value)) return true;
  if (/\brft\b/i.test(value)) return true;
  if (/\bafap\b/i.test(value)) return true;
  if (/^\d+\s+rounds?\b/i.test(value)) return true;
  if (/^rounds?\b/i.test(value)) return true;
  if (/^station\b/i.test(value)) return true;
  if (/\bat\s+each\s+station\b/i.test(value)) return true;
  if (/^max\s+reps?\b/i.test(value)) return true;
  if (/^\d+(?:\s*[-–]\s*\d+){2,}$/.test(value)) return true;
  return false;
}

function sideFields(token) {
  if (!token) return { side: null, sideToken: null };
  if (isBothSides(token)) return { side: "per_side", sideToken: null };
  if (isSingleSide(token)) return { side: null, sideToken: token.toUpperCase() };
  return { side: null, sideToken: null };
}

const DISTANCE_SUFFIX = /\s+(\d+)\s*(m|y|yds?)$/i;
const LOAD_SUFFIX = /\s+(\d+(?:\.\d+)?)\s*#$/;

function isExerciseLikeName(name) {
  const normalized = normalizeCircuitName(name);
  return normalized.length >= 2 && /[a-z]/.test(normalized);
}

function stripTrailingDose(name, dose) {
  let remaining = String(name ?? "").trim();
  const next = dose ? { ...dose } : {};

  const load = remaining.match(LOAD_SUFFIX);
  if (load) {
    const without = remaining.slice(0, load.index).trim();
    if (isExerciseLikeName(without)) {
      remaining = without;
      next.load = { value: Number(load[1]), unit: "#" };
    }
  }

  const distance = remaining.match(DISTANCE_SUFFIX);
  if (distance) {
    const without = remaining.slice(0, distance.index).trim();
    if (isExerciseLikeName(without)) {
      remaining = without;
      const unit = distance[2].toLowerCase().startsWith("yd") ? "y" : distance[2].toLowerCase();
      if (!next.kind) {
        next.kind = "distance";
        next.value = distance[1];
        next.unit = unit;
      }
    }
  }

  const hasDose = next.kind || next.load || next.side || next.sideToken;
  return { name: remaining, dose: hasDose ? next : dose };
}

/**
 * Strip a leading dose from a circuit exercise line.
 * Handles reps (`7 x Push-Up`, `10 Pullups`), distance (`400m Run`, `Run 400m`),
 * duration (`40s x Plank`, `30s R Side Bridge`), side-qualified counts
 * (`10RL x RFE Split Squat`, `15R Step Up`), and trailing load (`10 Bench Press 135#`).
 */
export function splitDoseAndName(text) {
  const value = String(text ?? "").trim();
  let leading = { dose: null, name: value };

  let match = value.match(/^(\d+)\s*(s|secs?|seconds?)\s*(?:x|×)\s+(.+)$/i);
  if (match) {
    leading = {
      dose: { kind: "duration", value: match[1], unit: "s" },
      name: match[3].trim(),
    };
  } else if ((match = value.match(/^(\d+)\s*(s|secs?|seconds?)\s+(?:(RL|LR|R|L)\s+)?(.+)$/i))) {
    leading = {
      dose: { kind: "duration", value: match[1], unit: "s", ...sideFields(match[3]) },
      name: match[4].trim(),
    };
  } else if ((match = value.match(/^(\d+)\s*(m|y|yds?)\s+(.+)$/i))) {
    const unit = match[2].toLowerCase().startsWith("yd") ? "y" : match[2].toLowerCase();
    leading = {
      dose: { kind: "distance", value: match[1], unit },
      name: match[3].trim(),
    };
  } else if ((match = value.match(/^(\d+)\s*(RL|LR|R|L)\s*(?:x|×)\s+(.+)$/i))) {
    leading = {
      dose: { kind: "reps", value: match[1], ...sideFields(match[2]) },
      name: match[3].trim(),
    };
  } else if ((match = value.match(/^(\d+)\s*(RL|LR|R|L)\s+(.+)$/i))) {
    leading = {
      dose: { kind: "reps", value: match[1], ...sideFields(match[2]) },
      name: match[3].trim(),
    };
  } else if ((match = value.match(/^(\d+)\s*(?:x|×)\s+(.+)$/i))) {
    leading = { dose: { kind: "reps", value: match[1] }, name: match[2].trim() };
  } else if ((match = value.match(/^(\d+)\s+(.+)$/)) && /[A-Za-z]/.test(match[2])) {
    leading = { dose: { kind: "reps", value: match[1] }, name: match[2].trim() };
  }

  return stripTrailingDose(leading.name, leading.dose);
}

function compactDose(dose) {
  const parts = [];
  if (dose.kind && dose.value != null) {
    parts.push(`1x${dose.value}${dose.unit ?? ""}`);
  }
  if (dose.side === "per_side") parts.push("Reps/side");
  else if (dose.sideToken) parts.push(dose.sideToken);
  if (dose.load?.value != null) parts.push(`${dose.load.value}#`);
  return parts.join(" | ");
}

function applyStructuredLoad(prescription, dose) {
  if (dose?.load?.value == null) return prescription;
  const loadToken = `${dose.load.value}#`;
  const unparsed = (prescription.unparsed_segments || [])
    .filter((segment) => segment !== loadToken);
  return {
    ...prescription,
    load: {
      kind: "weight",
      value: dose.load.value,
      min: null,
      max: null,
      unit: "lb",
      qualifier: null,
      text: loadToken,
    },
    unparsed_segments: unparsed,
    parse_status: unparsed.length === 0 && prescription.target
      ? "parsed"
      : prescription.parse_status,
  };
}

function prescriptionForCandidate(raw, dose) {
  if (!dose) return emptyPrescription();
  const compact = compactDose(dose);
  const parsed = compact ? parsePrescription(compact) : emptyPrescription();
  return applyStructuredLoad({ ...parsed, raw }, dose);
}

function matchSelectedExercise(candidateName, selected) {
  const candidateKey = normalizeCircuitName(candidateName);
  const candidateFolded = foldPlural(candidateKey);
  if (!candidateKey) return null;

  const indexed = selected.map((exercise) => {
    const key = normalizeCircuitName(exercise.name);
    return { exercise, key, folded: foldPlural(key) };
  }).filter((entry) => entry.key);

  const exact = indexed.filter((entry) => entry.key === candidateKey);
  if (exact.length === 1) return exact[0].exercise;
  if (exact.length > 1) return null;

  const folded = indexed.filter((entry) => entry.folded === candidateFolded);
  if (folded.length === 1) return folded[0].exercise;
  return null;
}

function lineSegments(raw) {
  if (!/\s\/\s/.test(raw)) return [raw];
  const parts = raw.split(/\s+\/\s+/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [raw];
}

/**
 * Turns raw circuit lines into reviewable candidate prescriptions.
 * selected_exercises may resolve identity, but unused selected entries are
 * never synthesized because that list can be incomplete or stale.
 */
export function parseCircuitChildren(rawText, selectedExercises = []) {
  if (typeof rawText !== "string") {
    return {
      children: [],
      issues: [createIssue("INVALID_CIRCUIT_TEXT", "error", 0, "Circuit instructions must be a string.")],
    };
  }

  const selected = normalizeSelectedExercises(selectedExercises);
  const hasSelected = selected.length > 0;
  const children = [];
  const issues = [];

  rawText.split(/\r?\n/).forEach((line, index) => {
    const lineNumber = index + 1;
    const rawLine = line.trim();
    if (!rawLine) return;
    if (isProtocolOrInstructionLine(rawLine)) return;

    lineSegments(rawLine).forEach((segment) => {
      if (isProtocolOrInstructionLine(segment)) return;
      const { dose, name } = splitDoseAndName(segment);
      if (!isExerciseLikeName(name)) return;

      const matched = matchSelectedExercise(name, selected);
      const child = {
        source_line_number: lineNumber,
        raw: segment,
        source_name: matched?.name || name.replace(/\*+$/, "").trim(),
        source_exercise_id: matched?.id ?? null,
        prescription: prescriptionForCandidate(segment, dose),
      };
      children.push(child);

      if (matched) return;
      if (hasSelected) {
        issues.push(createIssue(
          "UNRESOLVED_CIRCUIT_EXERCISE",
          "warning",
          lineNumber,
          `Circuit line ${lineNumber} looks like an exercise but did not uniquely match selected_exercises.`,
        ));
        return;
      }
      if (!dose) {
        issues.push(createIssue(
          "UNPARSED_CIRCUIT_LINE",
          "warning",
          lineNumber,
          `Could not identify a count and exercise name in circuit line ${lineNumber}.`,
        ));
      }
    });
  });

  return { children, issues };
}
