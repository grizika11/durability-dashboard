const EMPTY_PRESCRIPTION = {
  raw: "",
  parse_status: "raw",
  sets: null,
  target: null,
  side: null,
  load: null,
  tempo: null,
  rest: null,
  cues: null,
  equipment_setup: null,
  unparsed_segments: [],
};

function numeric(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function target(kind, value, unit = null, nested = null) {
  return { kind, value, nested, unit };
}

function parseLeadingTarget(segment) {
  const nested = segment.match(/^\s*(\d+)\s*x\s*\(\s*(\d+)\s*x\s*(\d+)\s*(s|y|m)\s*\)\s*$/i);
  if (nested) {
    const [, sets, count, value, unit] = nested;
    return {
      sets: numeric(sets),
      target: target("duration", null, null, {
        count: numeric(count),
        kind: unit.toLowerCase() === "s" ? "duration" : "distance",
        value: numeric(value),
        unit: unit.toLowerCase(),
      }),
    };
  }

  const compact = segment.match(/^\s*(\d+)\s*x\s*(\d+)\s*(s|y|m)?\s*$/i);
  if (!compact) return null;

  const [, sets, value, unit] = compact;
  const normalizedUnit = unit?.toLowerCase() ?? null;
  const kind = normalizedUnit === "s"
    ? "duration"
    : normalizedUnit === "y" || normalizedUnit === "m"
      ? "distance"
      : "reps";
  return {
    sets: numeric(sets),
    target: target(kind, numeric(value), normalizedUnit),
  };
}

function parseSide(segment) {
  if (/^reps?\s*\/\s*side$/i.test(segment.trim())) return { scope: "per_side" };
  if (/^alternate\s+sides?$/i.test(segment.trim())) return { scope: "alternating" };
  return null;
}

function parseRest(segment) {
  const match = segment.match(/^rest\s+(\d+(?:\.\d+)?)\s*(s|sec(?:onds?)?)\s+between\s+(reps?|sets?|exercises?|rounds?|components?)\s*$/i);
  if (!match) return null;
  const [, seconds, , sourceScope] = match;
  const singular = sourceScope.toLowerCase().replace(/s$/, "");
  const scopeByWord = {
    rep: "between_reps",
    set: "between_sets",
    exercise: "between_exercises",
    round: "between_rounds",
    component: "between_components",
  };
  return {
    scope: scopeByWord[singular],
    seconds: numeric(seconds),
  };
}

function parseTempo(segment) {
  const trimmed = segment.trim().replace(/^\*?note:\s*/i, "");
  const lower = trimmed.toLowerCase();
  const values = {
    eccentric_s: null,
    pause_bottom_s: null,
    concentric_s: null,
    pause_top_s: null,
    raw: segment.trim(),
  };

  let matched = false;
  for (const match of lower.matchAll(/(?:lower|down)\s*(?:for\s*)?(\d+(?:\.\d+)?)\s*s/g)) {
    values.eccentric_s = numeric(match[1]);
    matched = true;
  }
  for (const match of lower.matchAll(/(\d+(?:\.\d+)?)\s*s\s*down/g)) {
    values.eccentric_s = numeric(match[1]);
    matched = true;
  }
  for (const match of lower.matchAll(/(?:return|up)\s*(?:for\s*)?(\d+(?:\.\d+)?)\s*s/g)) {
    values.concentric_s = numeric(match[1]);
    matched = true;
  }
  for (const match of lower.matchAll(/(\d+(?:\.\d+)?)\s*s\s*hold\s+at\s+(?:the\s+)?top/g)) {
    values.pause_top_s = numeric(match[1]);
    matched = true;
  }
  for (const match of lower.matchAll(/(\d+(?:\.\d+)?)\s*s\s*hold\s+at\s+(?:the\s+)?bottom/g)) {
    values.pause_bottom_s = numeric(match[1]);
    matched = true;
  }
  return matched ? values : null;
}

function parseLoad(segment) {
  const trimmed = segment.trim();
  const start = trimmed.match(/^start\s*(?:at|@)\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(lb|kg)\b/i);
  const range = trimmed.match(/(?:^|\()\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(lb|kg)\b(?:\s+(to\s+start))?/i);
  const candidate = start ?? range;
  if (!candidate) return null;
  const [, min, max, unit] = candidate;
  return {
    kind: "weight",
    value: null,
    min: numeric(min),
    max: numeric(max),
    unit: unit.toLowerCase(),
    qualifier: start ? "start at" : range?.[4]?.toLowerCase() ?? null,
    text: null,
  };
}

function isCue(segment) {
  return /^(?:\*?note:\s*)?feel\s+this\s+in\b/i.test(segment.trim());
}

function isEquipmentOrSetup(segment) {
  const trimmed = segment.trim();
  if (!trimmed) return false;
  return /\b(?:rope|band|db|dumbbells?|sliders?|pad|box|trx|clock|yoga\s+block|block)\b/i.test(trimmed)
    || /^start\s+at\s+\d+(?:\.\d+)?\s*(?:\"|in|inch)/i.test(trimmed);
}

/**
 * Parses the repeatable parts of Tim's prescription language without treating
 * coaching prose as a machine-readable fact. The input string is never
 * changed; uncertain segments remain explicit data.
 */
export function parsePrescription(rawText) {
  const raw = typeof rawText === "string" ? rawText : "";
  const result = {
    ...EMPTY_PRESCRIPTION,
    raw,
    unparsed_segments: [],
  };
  const issues = [];

  if (typeof rawText !== "string") {
    result.unparsed_segments = rawText == null ? [] : [String(rawText)];
    return result;
  }

  const segments = raw.split("|").map((segment) => segment.trim()).filter(Boolean);
  if (segments.length === 0) return result;

  const equipment = [];
  const cues = [];
  let recognized = 0;

  segments.forEach((segment, index) => {
    if (index === 0) {
      const leading = parseLeadingTarget(segment);
      if (leading) {
        result.sets = leading.sets;
        result.target = leading.target;
        recognized += 1;
        return;
      }
    }

    const side = parseSide(segment);
    if (side) {
      result.side = side;
      recognized += 1;
      return;
    }

    const rest = parseRest(segment);
    if (rest) {
      result.rest = rest;
      recognized += 1;
      return;
    }

    const tempo = parseTempo(segment);
    if (tempo) {
      result.tempo = tempo;
      recognized += 1;
      return;
    }

    const load = parseLoad(segment);
    if (load) {
      result.load = load;
      recognized += 1;
      const remainder = segment.replace(/\(?\s*\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?\s*(?:lb|kg)\b[^)]*\)?/i, "").trim();
      if (remainder && !/^start\s*(?:at|@)?$/i.test(remainder)) equipment.push(remainder);
      return;
    }

    if (isCue(segment)) {
      cues.push(segment);
      recognized += 1;
      return;
    }

    if (isEquipmentOrSetup(segment)) {
      equipment.push(segment);
      recognized += 1;
      return;
    }

    result.unparsed_segments.push(segment);
  });

  result.cues = cues.length ? cues.join(" | ") : null;
  result.equipment_setup = equipment.length ? equipment.join(" | ") : null;
  if (recognized === 0) return result;
  result.parse_status = result.unparsed_segments.length === 0 ? "parsed" : "partial";
  return result;
}
