import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { translateTrueCoachProgram } from "../translateTrueCoachProgram";
import { prepareTrueCoachImportDocument } from "../prepareTrueCoachImport";

function fixture(name) {
  return JSON.parse(readFileSync(
    new URL(`./fixtures/${name}`, import.meta.url),
    "utf8",
  ));
}

function miniProgram(id, overrides = {}) {
  const workoutId = `${id}-w1`;
  const itemId = `${id}-i1`;
  const exerciseId = `${id}-e1`;
  const workout = {
    id: workoutId,
    program_id: id,
    title: "Day 1",
    rest_day: false,
    rest_day_instructions: "",
    warmup: null,
    cooldown: null,
    position: 1,
    order: 1,
    hidden: false,
    workout_item_ids: [itemId],
    ...overrides.workout,
  };
  const item = {
    id: itemId,
    workout_id: workoutId,
    name: "Squat",
    info: "3x10",
    is_circuit: false,
    linked: false,
    position: 1,
    exercise_id: exerciseId,
    attachments: [],
    ...overrides.item,
  };
  return {
    program: {
      id,
      name: overrides.name || `Program ${id}`,
      description: null,
      highest_position: 1,
      workout_ids: [workoutId],
      ...overrides.program,
    },
    workouts: [workout],
    workout_items: [item],
    exercises: overrides.exercises === undefined
      ? [{ id: exerciseId, name: "Squat" }]
      : overrides.exercises,
  };
}

function corpusFromPrograms(programs, extra = {}) {
  return {
    format_version: 1,
    source: "truecoach",
    programs: programs.map((entry) => entry.program),
    workouts: programs.flatMap((entry) => entry.workouts),
    workout_items: programs.flatMap((entry) => entry.workout_items),
    exercises: programs.flatMap((entry) => entry.exercises || []),
    comments: [],
    program_tags: [],
    extraction: {
      conflicts: extra.conflicts || [],
      timeline_repairs: extra.timeline_repairs || [],
      synthetic_program_ids: extra.synthetic_program_ids || [],
      parse_errors: [],
      response_body_count: 0,
      bodyless_workout_response_count: 0,
    },
  };
}

describe("prepareTrueCoachImportDocument", () => {
  it("prepares an existing single-program Olga document", () => {
    const source = fixture("olga.truecoach.json");
    const prepared = prepareTrueCoachImportDocument(source);

    expect(prepared.kind).toBe("single");
    expect(prepared.corpusReport).toBeNull();
    expect(prepared.entries).toHaveLength(1);
    expect(prepared.entries[0]).toMatchObject({
      sourceProgramId: "program-1",
      name: "Example Rich Program",
      warningCount: 0,
    });
    expect(prepared.entries[0].canonical).toEqual(translateTrueCoachProgram(source));
    expect(prepared.warningCount).toBe(0);
  });

  it("splits a complete multi-program corpus in source order", () => {
    const first = miniProgram("alpha");
    const second = miniProgram("beta", { name: "Second Block" });
    const corpus = corpusFromPrograms([first, second]);

    const prepared = prepareTrueCoachImportDocument(corpus);

    expect(prepared.kind).toBe("corpus");
    expect(prepared.entries.map((entry) => entry.sourceProgramId)).toEqual(["alpha", "beta"]);
    expect(prepared.entries.map((entry) => entry.name)).toEqual([
      "Program alpha",
      "Second Block",
    ]);
    expect(prepared.corpusReport).toMatchObject({
      complete: true,
      counts: {
        programs: 2,
        workouts: 2,
        workout_items: 2,
      },
      missing_exercise_ids: [],
    });
    expect(prepared.warningCount).toBe(0);
  });

  it("rejects unsupported JSON shapes", () => {
    const message = /Unsupported TrueCoach JSON/;
    expect(() => prepareTrueCoachImportDocument(null)).toThrow(message);
    expect(() => prepareTrueCoachImportDocument([])).toThrow(message);
    expect(() => prepareTrueCoachImportDocument({ workouts: [] })).toThrow(message);
    expect(() => prepareTrueCoachImportDocument({ program: { name: "X" } })).toThrow(message);
  });

  it("rejects a corpus with missing referenced workouts", () => {
    const program = miniProgram("gap");
    program.program.workout_ids = ["gap-w1", "gap-w-missing"];
    const corpus = corpusFromPrograms([program]);

    expect(() => prepareTrueCoachImportDocument(corpus)).toThrow(
      /missing referenced workout.*gap-w-missing/i,
    );
  });

  it("rejects a corpus with missing referenced exercise definitions", () => {
    const program = miniProgram("ghost", {
      exercises: [],
    });
    const corpus = corpusFromPrograms([program]);

    expect(() => prepareTrueCoachImportDocument(corpus)).toThrow(
      /missing referenced exercise definition.*ghost-e1/i,
    );
  });

  it("rejects a corpus with orphan workout items", () => {
    const program = miniProgram("orphan");
    const corpus = corpusFromPrograms([program]);
    corpus.workout_items.push({
      id: "loose-item",
      workout_id: "no-such-workout",
      name: "Hang",
      info: "3x10",
      position: 1,
      exercise_id: "orphan-e1",
    });

    expect(() => prepareTrueCoachImportDocument(corpus)).toThrow(/orphan workout item.*loose-item/i);
  });

  it("rejects a corpus with resource conflicts", () => {
    const corpus = corpusFromPrograms([miniProgram("clash")], {
      conflicts: [{ type: "program", id: "clash" }],
    });

    expect(() => prepareTrueCoachImportDocument(corpus)).toThrow(/resource conflict.*program clash/i);
  });

  it("blocks the entire preflight when one canonical program has errors", () => {
    const good = miniProgram("ok");
    const bad = miniProgram("broken", {
      name: "Broken Timeline",
      workout: { position: null },
    });
    const corpus = corpusFromPrograms([good, bad]);

    expect(() => prepareTrueCoachImportDocument(corpus)).toThrow(
      /Import blocked: Broken Timeline has 3 parse errors \(e.g. Workout is missing a positive integer position\.\)/,
    );
  });

  it("keeps warning-severity issues non-blocking and exposes their count", () => {
    const warned = miniProgram("soft", {
      name: "Soft Warning",
      workout: { order: null },
    });
    const prepared = prepareTrueCoachImportDocument(corpusFromPrograms([warned]));

    expect(prepared.entries).toHaveLength(1);
    expect(prepared.warningCount).toBeGreaterThan(0);
    expect(prepared.entries[0].warningCount).toBe(prepared.warningCount);
    expect(prepared.entries[0].canonical.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "MISSING_WORKOUT_ORDER",
          severity: "warning",
        }),
      ]),
    );
  });

  it("does not mutate single-program or corpus source documents", () => {
    const single = fixture("olga.truecoach.json");
    const corpus = corpusFromPrograms([miniProgram("alpha"), miniProgram("beta")]);
    const singleBefore = structuredClone(single);
    const corpusBefore = structuredClone(corpus);

    prepareTrueCoachImportDocument(single);
    prepareTrueCoachImportDocument(corpus);

    expect(single).toEqual(singleBefore);
    expect(corpus).toEqual(corpusBefore);
  });

  it("rejects an empty corpus before returning entries", () => {
    expect(() => prepareTrueCoachImportDocument(corpusFromPrograms([]))).toThrow(
      /corpus contains no programs/i,
    );
  });

  it("rejects a program missing a source ID", () => {
    const nameless = miniProgram("gone", {
      name: "No Identity",
      program: { id: null, name: "No Identity" },
    });
    expect(() => prepareTrueCoachImportDocument(nameless)).toThrow(
      /No Identity is missing a source program ID/,
    );
  });

  it("rejects a program with an empty name", () => {
    const blank = miniProgram("blank", { name: "   " });
    expect(() => prepareTrueCoachImportDocument(blank)).toThrow(
      /program blank is missing a name/,
    );
  });

  it("rejects duplicate source program IDs in one document", () => {
    const first = miniProgram("same", { name: "First Copy" });
    const second = miniProgram("same", { name: "Second Copy" });
    second.workouts[0].id = "same-w2";
    second.workouts[0].program_id = "same";
    second.workout_items[0].id = "same-i2";
    second.workout_items[0].workout_id = "same-w2";
    second.program.workout_ids = ["same-w2"];

    expect(() => prepareTrueCoachImportDocument(corpusFromPrograms([first, second]))).toThrow(
      /duplicate source program ID same \(e.g. First Copy and Second Copy\)/,
    );
  });
});
