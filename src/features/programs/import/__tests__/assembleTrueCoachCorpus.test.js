import { describe, expect, it } from "vitest";
import {
  extractTrueCoachCorpusFromHars,
  mergeTrueCoachCorpora,
  splitTrueCoachCorpus,
  validateTrueCoachCorpus,
} from "../assembleTrueCoachCorpus";

function entry(url, payload, startedDateTime = "2026-01-01T00:00:00.000Z") {
  return {
    startedDateTime,
    request: { url },
    response: {
      content: payload == null ? {} : { text: JSON.stringify(payload) },
    },
  };
}

describe("assembleTrueCoachCorpus", () => {
  it("merges program and workout envelopes into importer-shaped sources", () => {
    const har = {
      log: {
        entries: [
          entry("https://app.truecoach.co/proxy/api/programs?page=1&per_page=25", {
            programs: [{ id: 7, name: "Program", highest_position: 2, workout_ids: [10, 11] }],
          }),
          entry("https://app.truecoach.co/coach/programs/7/workouts", null, "2026-01-01T00:00:01.000Z"),
          entry("https://app.truecoach.co/proxy/api/workouts?ids%5B%5D=10&ids%5B%5D=11", {
            workouts: [
              { id: 10, program_id: 7, position: 1, workout_item_ids: [100] },
              { id: 11, program_id: 7, position: 2, workout_item_ids: [] },
            ],
            workout_items: [{ id: 100, workout_id: 10, exercise_id: 5 }],
            comments: [],
          }, "2026-01-01T00:00:02.000Z"),
          entry("https://app.truecoach.co/proxy/api/exercises", {
            exercises: [{ id: 5, name: "Squat" }],
          }, "2026-01-01T00:00:03.000Z"),
        ],
      },
    };

    const corpus = extractTrueCoachCorpusFromHars([har]);
    const report = validateTrueCoachCorpus(corpus);
    const split = splitTrueCoachCorpus(corpus);

    expect(report.complete).toBe(true);
    expect(report.counts).toMatchObject({ programs: 1, referenced_workouts: 2, workouts: 2 });
    expect(split).toHaveLength(1);
    expect(split[0].coverage.complete).toBe(true);
    expect(split[0].source).toMatchObject({
      program: { id: 7 },
      workouts: [{ id: 10 }, { id: 11 }],
      workout_items: [{ id: 100 }],
      exercises: [{ id: 5 }],
    });
  });

  it("reports bodyless referenced workouts instead of producing a false complete result", () => {
    const har = {
      log: {
        entries: [
          entry("https://app.truecoach.co/coach/programs/9/workouts", null),
          entry("https://app.truecoach.co/proxy/api/workouts?ids%5B%5D=90&ids%5B%5D=91", null, "2026-01-01T00:00:01.000Z"),
          entry("https://app.truecoach.co/proxy/api/workouts?ids%5B%5D=90", {
            workouts: [{ id: 90, program_id: 9, position: 1 }],
            workout_items: [],
          }, "2026-01-01T00:00:02.000Z"),
        ],
      },
    };

    const corpus = extractTrueCoachCorpusFromHars([har]);
    const report = validateTrueCoachCorpus(corpus);

    expect(report.complete).toBe(false);
    expect(report.missing_workout_ids).toEqual(["91"]);
    expect(report.incomplete_programs[0]).toMatchObject({ program_id: "9" });
  });

  it("treats reordered program workout ids as the same program metadata", () => {
    const corpus = mergeTrueCoachCorpora([
      {
        programs: [{ id: 10, name: "Program", workout_ids: [2, 1] }],
        workouts: [
          { id: 1, program_id: 10 },
          { id: 2, program_id: 10 },
        ],
      },
      {
        programs: [{ id: 10, name: "Program", workout_ids: [1, 2] }],
      },
    ]);

    expect(corpus.extraction.conflicts).toEqual([]);
    expect(validateTrueCoachCorpus(corpus).complete).toBe(true);
  });

  it("extends stale program metadata to retain later positioned workouts", () => {
    const corpus = mergeTrueCoachCorpora([{
      programs: [{ id: 10, name: "Program", highest_position: 6, workout_ids: [1] }],
      workouts: [{ id: 1, program_id: 10, position: 7 }],
    }]);

    expect(corpus.programs[0].highest_position).toBe(7);
    expect(corpus.extraction.timeline_repairs).toEqual([{
      program_id: "10",
      source_highest_position: 6,
      repaired_highest_position: 7,
    }]);
  });
});
