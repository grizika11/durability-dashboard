// Adapter + formatters that turn the canonical Durability JSON (produced by the
// TrueCoach translator) into a mutable, id-stamped model the builder renders and
// reorders. Pure functions only — no React, no side effects — mirroring the
// translator's own discipline so this stays unit-testable.

let _uid = 0;
const uid = (prefix) => `${prefix}-${(_uid += 1)}`;

// ─── Prescription formatting ─────────────────────────────────────────────────
// Turns a structured prescription into display pieces. Falls back to the raw
// string whenever parsing was partial/raw, so nothing the coach wrote is lost.

function formatTarget(sets, target) {
  if (!target) return sets ? `${sets} sets` : "";
  let core;
  if (target.nested) {
    const n = target.nested;
    core = `(${n.count}×${n.value ?? ""}${n.unit ?? ""})`;
  } else if (target.value != null) {
    core = `${target.value}${target.unit ?? ""}`;
  } else {
    core = target.kind || "";
  }
  return sets ? `${sets}×${core}` : core;
}

function formatLoad(load) {
  if (!load) return null;
  if (load.kind === "weight") {
    const range =
      load.min != null && load.max != null
        ? `${load.min}–${load.max}`
        : load.value != null
        ? `${load.value}`
        : null;
    if (!range) return null;
    const unit = load.unit ? ` ${load.unit}` : "";
    return load.qualifier ? `${load.qualifier} ${range}${unit}` : `${range}${unit}`;
  }
  return load.text || null;
}

function formatRest(rest) {
  if (!rest) return null;
  const scope = (rest.scope || "").replace(/_/g, " ");
  return rest.seconds != null ? `rest ${rest.seconds}s ${scope}`.trim() : `rest ${scope}`.trim();
}

// Returns { primary, side, meta[], cue, raw, parseStatus }.
export function formatPrescription(p) {
  if (!p) return { primary: "", side: null, meta: [], cue: null, raw: "", parseStatus: "raw" };

  const primary = formatTarget(p.sets, p.target);
  const side =
    p.side?.scope === "per_side" ? "/side" : p.side?.scope === "alternating" ? "alt" : null;

  const meta = [];
  const load = formatLoad(p.load);
  if (load) meta.push(load);
  if (p.equipment_setup) meta.push(p.equipment_setup);
  if (p.tempo?.raw) meta.push(p.tempo.raw.replace(/^\*?NOTE:\s*/i, "").trim());
  const rest = formatRest(p.rest);
  if (rest) meta.push(rest);

  return {
    primary: primary || (p.parse_status === "parsed" ? "" : p.raw),
    side,
    meta,
    cue: p.cues || null,
    raw: p.raw || "",
    parseStatus: p.parse_status || "raw",
  };
}

// ─── Canonical → builder model ───────────────────────────────────────────────
// Flattens each workout's components into an ordered exercise list (the reorder
// unit), while retaining component type + a group id so supersets/circuits stay
// visually grouped. Every node gets a stable local id for React keys and DnD.

function buildExercises(components) {
  const exercises = [];
  (components || []).forEach((component) => {
    const groupId = uid("group");
    const grouped = (component.exercise_prescriptions || []).length > 1;
    (component.exercise_prescriptions || []).forEach((ep) => {
      exercises.push({
        id: uid("ex"),
        groupId,
        componentType: component.type, // single | linked_set | circuit
        grouped,
        name: (ep.source_name || "").trim() || "Unnamed exercise",
        sourceExerciseId: ep.source_exercise_id, // null ⇒ unmatched to library
        prescription: ep.prescription,
      });
    });
  });
  return exercises;
}

export function canonicalToBuilderModel(canonical) {
  _uid = 0; // deterministic ids per build
  const program = canonical?.program || {};
  return {
    name: program.name || "Untitled program",
    source: canonical?.source || null,
    manifest: canonical?.manifest || null,
    issues: canonical?.issues || [],
    days: (program.days || []).map((day) => ({
      id: uid("day"),
      dayNumber: day.day_number,
      dayType: day.day_type,
      workouts: (day.workouts || []).map((w) => ({
        id: uid("wk"),
        title: w.title || `Day ${day.day_number}`,
        restDay: !!w.rest_day,
        warmup: w.warmup || null,
        cooldown: w.cooldown || null,
        exercises: buildExercises(w.components),
      })),
    })),
  };
}

// Adapts get_imported_program RPC JSON into the same builder model shape.
export function importedProgramToBuilderModel(dbProgram) {
  _uid = 0;
  if (!dbProgram) {
    return {
      name: "Untitled program",
      source: null,
      manifest: null,
      issues: [],
      days: [],
      programId: null,
    };
  }

  const days = dbProgram.days || [];
  const workoutCount = days.flatMap((d) => d.workouts || []).length;
  const exerciseCount = days
    .flatMap((d) => d.workouts || [])
    .flatMap((w) => w.components || [])
    .flatMap((c) => c.exercise_prescriptions || []).length;

  return {
    name: dbProgram.name || "Untitled program",
    source: dbProgram.source || null,
    manifest: {
      canonical_workout_count: workoutCount,
      canonical_prescription_count: exerciseCount,
    },
    issues: [],
    programId: dbProgram.program_id ?? null,
    days: days.map((day) => ({
      id: uid("day"),
      dayNumber: day.day_number,
      dayType: day.day_type || "training",
      workouts: (day.workouts || []).map((w) => ({
        id: w.id != null ? `wk-db-${w.id}` : uid("wk"),
        title: w.title || `Day ${day.day_number}`,
        restDay: false,
        warmup: w.warmup || null,
        cooldown: w.cooldown || null,
        exercises: buildExercises(w.components),
      })),
    })),
  };
}

// Human label for a component type, used for the group badge.
export const COMPONENT_LABEL = {
  single: null,
  linked_set: "Superset",
  circuit: "Circuit",
};
