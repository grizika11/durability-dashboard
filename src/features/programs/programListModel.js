import { C } from "../../lib/theme";

const SOURCE_CHIPS = {
  import: { label: "Imported", color: "#7c3aed", background: "#7c3aed18" },
  builder: { label: "Built", color: C.limeDim, background: "#c8e64e28" },
  other: { label: "Program", color: C.sub, background: "#71717a18" },
};

function plural(count, singular, pluralForm) {
  const n = Number(count) || 0;
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** Chip colors/label for a list_programs_for_builder `source` value. */
export function sourceChip(source) {
  return SOURCE_CHIPS[source] || SOURCE_CHIPS.other;
}

export function filterProgramsByName(programs, query) {
  const rows = Array.isArray(programs) ? programs : [];
  const q = String(query || "").trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((p) => String(p?.name || "").toLowerCase().includes(q));
}

/** "W weeks · X workouts · Y exercises · Z assigned" */
export function formatProgramMeta(program) {
  return [
    plural(program?.week_count, "week", "weeks"),
    plural(program?.workout_count, "workout", "workouts"),
    plural(program?.exercise_count, "exercise", "exercises"),
    `${Number(program?.assigned_count) || 0} assigned`,
  ].join(" · ");
}

/** Dropdown label: name + source + week count. */
export function formatAssignProgramLabel(program) {
  const name = (program?.name || "").trim() || `Program ${program?.program_id ?? ""}`.trim();
  const weeks = Number(program?.week_count) || 0;
  return `${name} · ${sourceChip(program?.source).label} · ${weeks} week${weeks === 1 ? "" : "s"}`;
}
