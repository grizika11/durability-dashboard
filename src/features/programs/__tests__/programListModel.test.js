import { describe, expect, it } from "vitest";
import {
  filterProgramsByName,
  formatAssignProgramLabel,
  formatProgramMeta,
  sourceChip,
} from "../programListModel";

const sample = [
  {
    program_id: 1,
    name: "Strength Block",
    description: "Lower body",
    week_count: 4,
    day_count: 12,
    workout_count: 1,
    exercise_count: 8,
    assigned_count: 0,
    source: "import",
  },
  {
    program_id: 2,
    name: "Return to Play",
    week_count: 1,
    workout_count: 2,
    exercise_count: 1,
    assigned_count: 3,
    source: "builder",
  },
];

describe("programListModel", () => {
  it("filters programs by name case-insensitively", () => {
    expect(filterProgramsByName(sample, "strength")).toEqual([sample[0]]);
    expect(filterProgramsByName(sample, "PLAY")).toEqual([sample[1]]);
    expect(filterProgramsByName(sample, "  ")).toEqual(sample);
    expect(filterProgramsByName(sample, "zzz")).toEqual([]);
    expect(filterProgramsByName(null, "x")).toEqual([]);
  });

  it("formats program meta with pluralization", () => {
    expect(formatProgramMeta(sample[0])).toBe(
      "4 weeks · 1 workout · 8 exercises · 0 assigned",
    );
    expect(formatProgramMeta(sample[1])).toBe(
      "1 week · 2 workouts · 1 exercise · 3 assigned",
    );
    expect(formatProgramMeta({})).toBe(
      "0 weeks · 0 workouts · 0 exercises · 0 assigned",
    );
  });

  it("maps source chips", () => {
    expect(sourceChip("import").label).toBe("Imported");
    expect(sourceChip("builder").label).toBe("Built");
    expect(sourceChip("other").label).toBe("Program");
    expect(sourceChip("nope").label).toBe("Program");
  });

  it("formats assign dropdown labels", () => {
    expect(formatAssignProgramLabel(sample[0])).toBe(
      "Strength Block · Imported · 4 weeks",
    );
    expect(formatAssignProgramLabel(sample[1])).toBe(
      "Return to Play · Built · 1 week",
    );
    expect(formatAssignProgramLabel({ program_id: 9, source: "other" })).toBe(
      "Program 9 · Program · 0 weeks",
    );
  });
});
