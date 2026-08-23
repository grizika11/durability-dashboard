import { describe, expect, it } from "vitest";
import {
  clearSelection,
  createSelectionState,
  groupAssignmentResults,
  previewSchedule,
  publishedProgramsFromDrafts,
  selectAllAthletes,
  selectionCount,
  selectedAthleteIds,
  todayCalendarDate,
  toggleAthlete,
  workoutDayIndexesForProgram,
} from "../assignmentModel";

describe("assignmentModel", () => {
  it("toggles selection membership", () => {
    let sel = createSelectionState();
    sel = toggleAthlete(sel, "a1");
    sel = toggleAthlete(sel, "a2");
    expect(selectionCount(sel)).toBe(2);
    sel = toggleAthlete(sel, "a1");
    expect(selectedAthleteIds(sel)).toEqual(["a2"]);
    sel = selectAllAthletes(["a1", "a2", "a3"]);
    expect(selectionCount(sel)).toBe(3);
    expect(selectionCount(clearSelection())).toBe(0);
  });

  it("previews relative schedule from Day 1", () => {
    expect(previewSchedule("2026-08-10", [1, 3])).toEqual([
      { day_index: 1, scheduled_date: "2026-08-10" },
      { day_index: 3, scheduled_date: "2026-08-12" },
    ]);
  });

  it("keeps calendar-date previews stable outside UTC", () => {
    expect(previewSchedule("2026-08-10", [1, 3])).toEqual([
      { day_index: 1, scheduled_date: "2026-08-10" },
      { day_index: 3, scheduled_date: "2026-08-12" },
    ]);
    expect(previewSchedule("2026-02-30", [1])).toEqual([]);
  });

  it("uses the catalog's sparse absolute workout days when available", () => {
    expect(workoutDayIndexesForProgram({ workout_day_indexes: [12, 1, 12, 5] })).toEqual([
      1, 5, 12,
    ]);
    expect(previewSchedule("2026-08-10", workoutDayIndexesForProgram({
      workout_day_indexes: [5, 12],
    }))).toEqual([
      { day_index: 5, scheduled_date: "2026-08-14" },
      { day_index: 12, scheduled_date: "2026-08-21" },
    ]);
    expect(workoutDayIndexesForProgram({ workout_day_indexes: [] })).toEqual([]);
    expect(workoutDayIndexesForProgram({})).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("uses the local calendar day for the assignment default", () => {
    expect(todayCalendarDate(new Date(2026, 7, 10, 23, 30))).toBe("2026-08-10");
  });

  it("buckets mixed RPC outcomes", () => {
    const grouped = groupAssignmentResults([
      { athlete_id: "a", status: "assigned" },
      { athlete_id: "b", status: "has_live_program" },
      { athlete_id: "c", status: "already_assigned" },
      { athlete_id: "d", status: "failed", message: "boom" },
    ]);
    expect(grouped.assigned).toHaveLength(1);
    expect(grouped.has_live_program).toHaveLength(1);
    expect(grouped.already_assigned).toHaveLength(1);
    expect(grouped.failed).toHaveLength(1);
  });

  it("filters published programs from draft list", () => {
    const programs = publishedProgramsFromDrafts([
      { draft_id: "1", status: "draft", published_program_id: null, name: "A" },
      { draft_id: "2", status: "published", published_program_id: 9, name: "B" },
    ]);
    expect(programs).toEqual([
      expect.objectContaining({ program_id: 9, name: "B", draft_id: "2" }),
    ]);
  });
});
