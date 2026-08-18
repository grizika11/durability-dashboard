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

/** Preview scheduled dates for a relative 7-day program from Day 1. */
export function previewSchedule(startDate, dayIndexes = [1, 2, 3, 4, 5, 6, 7]) {
  if (!startDate) return [];
  const base = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return [];
  return dayIndexes.map((dayIndex) => {
    const d = new Date(base);
    d.setDate(base.getDate() + (dayIndex - 1));
    return {
      day_index: dayIndex,
      scheduled_date: d.toISOString().slice(0, 10),
    };
  });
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
