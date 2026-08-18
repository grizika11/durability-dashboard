/** Centralized user-facing copy for mass program assignment. */

export function athleteDisplayName(athlete) {
  return [athlete?.first_name, athlete?.last_name].filter(Boolean).join(" ") || "Athlete";
}

export function assignmentStatusLabel(status) {
  const labels = {
    assigned: "Assigned",
    already_assigned: "Already assigned",
    has_live_program: "Has a live program",
    not_in_organization: "Not in organization",
    failed: "Failed",
  };
  return labels[status] || status || "Unknown";
}

export function assignmentStatusDescription(status) {
  const labels = {
    assigned: "Program scheduled from the selected Day 1 date.",
    already_assigned: "Same program and start date were already on this athlete.",
    has_live_program: "Athlete already has a planned, active, or paused program.",
    not_in_organization: "Athlete is not an organization user.",
    failed: "Assignment failed for this athlete; others were unaffected.",
  };
  return labels[status] || "";
}

export const assignCopy = {
  title: "Assign Program",
  subtitle: "Publish from Workout Builder first, then assign one program to many athletes.",
  pickProgram: "Published program",
  pickDate: "Day 1 date",
  pickAthletes: "Athletes",
  selectAll: "Select all",
  clearAll: "Clear",
  selectedCount: (n) => `${n} selected`,
  previewTitle: "Schedule preview",
  confirm: "Assign program",
  confirming: "Assigning…",
  emptyPrograms: "No published programs yet. Publish a draft from Workout Builder.",
  emptyAthletes: "No athletes in this organization.",
  loadingAthletes: "Loading athletes…",
  confirmBulk: (n, name) =>
    `Assign “${name}” to ${n} athlete${n === 1 ? "" : "s"}? This cannot be undone from here.`,
};
