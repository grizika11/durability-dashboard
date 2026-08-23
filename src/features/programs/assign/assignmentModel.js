/** Pure selection + outcome bucketing for mass assign. No React, no Supabase. */

export function createSelectionState(athleteIds = []) {
  return new Set(athleteIds);
}

export function toggleAthlete(selection, athleteId) {
  const next = new Set(selection);
  if (next.has(athleteId)) next.delete(athleteId);
  else next.add(athleteId);
  return next;
}

export function selectAllAthletes(athleteIds) {
  return new Set(athleteIds);
}

export function clearSelection() {
  return new Set();
}

export function selectionCount(selection) {
  return selection?.size || 0;
}

export function selectedAthleteIds(selection) {
  return Array.from(selection || []);
}

/**
 * Treat an HTML date input as a calendar date, never a local DateTime. This
 * keeps the schedule stable for users east or west of UTC.
 */
function parseCalendarDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year
    || utc.getUTCMonth() !== month - 1
    || utc.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

export function todayCalendarDate(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Preview scheduled dates for a relative program from Day 1. */
export function previewSchedule(startDate, dayIndexes = [1, 2, 3, 4, 5, 6, 7]) {
  const base = parseCalendarDate(startDate);
  if (!base) return [];
  return dayIndexes.map((dayIndex) => {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + (dayIndex - 1));
    return {
      day_index: dayIndex,
      scheduled_date: d.toISOString().slice(0, 10),
    };
  });
}

/** Read the additive catalog schedule contract with a safe legacy fallback. */
export function workoutDayIndexesForProgram(program) {
  const raw = program?.workout_day_indexes;
  if (!Array.isArray(raw)) return [1, 2, 3, 4, 5, 6, 7];
  const dayIndexes = [...new Set(raw.map(Number))]
    .filter((dayIndex) => Number.isInteger(dayIndex) && dayIndex >= 1)
    .sort((a, b) => a - b);
  return dayIndexes;
}

/**
 * Bucket RPC results the way roster groups outcomes — for jump chips / sections.
 */
export function groupAssignmentResults(results = []) {
  const groups = {
    assigned: [],
    already_assigned: [],
    has_live_program: [],
    not_in_organization: [],
    failed: [],
  };
  for (const row of results) {
    const key = groups[row.status] ? row.status : "failed";
    groups[key].push(row);
  }
  return groups;
}

export function publishedProgramsFromDrafts(drafts = []) {
  return (drafts || [])
    .filter((d) => d.status === "published" && d.published_program_id != null)
    .map((d) => ({
      draft_id: d.draft_id,
      program_id: d.published_program_id,
      name: d.name,
      published_at: d.published_at,
      updated_at: d.updated_at,
    }));
}
