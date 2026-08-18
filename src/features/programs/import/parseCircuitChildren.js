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

/**
 * Turns raw circuit lines into reviewable candidate prescriptions. It never
 * resolves a Movement ID because a name match is not proof of identity.
 */
export function parseCircuitChildren(rawText) {
  if (typeof rawText !== "string") {
    return {
      children: [],
      issues: [createIssue("INVALID_CIRCUIT_TEXT", "error", 0, "Circuit instructions must be a string.")],
    };
  }

  const children = [];
  const issues = [];
  rawText.split(/\r?\n/).forEach((line, index) => {
    const lineNumber = index + 1;
    const raw = line.trim();
    if (!raw) return;

    const match = raw.match(/^(?:(\d+)\s*(?:x|×)\s*)?(\d+)\s+(.+)$/i);
    if (!match) {
      children.push({
        source_line_number: lineNumber,
        raw,
        source_name: raw,
        prescription: parsePrescription(raw),
      });
      issues.push(createIssue("UNPARSED_CIRCUIT_LINE", "warning", lineNumber, `Could not identify a count and exercise name in circuit line ${lineNumber}.`));
      return;
    }

    const [, sets, reps, sourceName] = match;
    const leading = sets ? `${sets}x${reps}` : `1x${reps}`;
    const prescription = parsePrescription(leading);
    children.push({
      source_line_number: lineNumber,
      raw,
      source_name: sourceName.trim(),
      prescription: { ...prescription, raw },
    });
  });

  return { children, issues };
}
