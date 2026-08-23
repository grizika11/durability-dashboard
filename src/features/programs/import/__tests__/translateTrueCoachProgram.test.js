import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { translateTrueCoachProgram } from "../translateTrueCoachProgram";
import { validateCanonicalProgram } from "../validateCanonicalProgram";

function fixture(name) {
  return JSON.parse(readFileSync(
    new URL(`./fixtures/${name}`, import.meta.url),
    "utf8",
  ));
}

describe("translateTrueCoachProgram", () => {
  it("matches the independently authored Olga canonical fixture", () => {
    const source = fixture("olga.truecoach.json");
    const expected = fixture("olga.expected.json");

    expect(translateTrueCoachProgram(source)).toEqual(expected);
  });

  it("accounts for every Olga workout and item without losing raw prescriptions", () => {
    const source = fixture("olga.truecoach.json");
    const canonical = translateTrueCoachProgram(source);
    const validation = validateCanonicalProgram(source, canonical);

    expect(validation).toEqual({
      valid: true,
      issues: [],
      counts: {
        source_workouts: 2,
        canonical_workouts: 2,
        source_items: 16,
        accounted_source_items: 16,
        canonical_prescriptions: 16,
      },
    });
  });

  it("is deterministic and does not mutate the source fixture", () => {
    const source = fixture("olga.truecoach.json");
    const before = structuredClone(source);

    expect(translateTrueCoachProgram(source)).toEqual(translateTrueCoachProgram(source));
    expect(source).toEqual(before);
  });

  function circuitSource(item) {
    return {
      program: {
        id: "program-circuit-1",
        name: "Circuit Regression",
        highest_position: 1,
      },
      workouts: [{
        id: "workout-1",
        program_id: "program-circuit-1",
        title: "Day 1",
        rest_day: false,
        rest_day_instructions: "",
        warmup: null,
        warmup_selected_exercises: [],
        cooldown: null,
        cooldown_selected_exercises: [],
        position: 1,
        order: 1,
        hidden: false,
      }],
      workout_items: [{
        id: "item-1",
        workout_id: "workout-1",
        position: 1,
        linked: false,
        is_circuit: true,
        ...item,
      }],
      exercises: [],
    };
  }

  function circuitComponent(source) {
    return translateTrueCoachProgram(source).program.days[0].workouts[0].components[0];
  }

  it("translates Sit-Up + Double Under with title, full info, and two exercises", () => {
    const source = fixture("situp-double-under.truecoach.json");
    const expected = fixture("situp-double-under.expected.json");
    const canonical = translateTrueCoachProgram(source);
    const component = canonical.program.days[0].workouts[0].components[0];
    const info = source.workout_items[0].info;

    expect(canonical).toEqual(expected);
    expect(component.type).toBe("circuit");
    expect(component.source_name).toBe("Sit-Up + Double Under");
    expect(component.raw_instructions).toBe(info);
    expect(component.exercise_prescriptions.map((ep) => ep.source_name)).toEqual([
      "Sit-Up",
      "Double Unders",
    ]);
    expect(component.exercise_prescriptions.map((ep) => ep.source_exercise_id)).toEqual([
      "2078",
      "11447",
    ]);
    expect(component.exercise_prescriptions.every((ep) => ep.prescription.raw === "")).toBe(true);
    expect(canonical.issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(validateCanonicalProgram(source, canonical).valid).toBe(true);
  });

  it("translates dose-prefixed circuit exercises", () => {
    const component = circuitComponent(circuitSource({
      name: "Push circuit",
      info: "7 x Push-Up",
      selected_exercises: [{ id: 9, name: "Push-Up" }],
    }));
    expect(component.exercise_prescriptions).toEqual([
      expect.objectContaining({
        source_name: "Push-Up",
        source_exercise_id: "9",
        prescription: expect.objectContaining({ raw: "7 x Push-Up" }),
      }),
    ]);
  });

  it("keeps a raw-text exercise omitted from selected_exercises", () => {
    const component = circuitComponent(circuitSource({
      name: "Mixed",
      info: "Sit-Up\nBurpee",
      selected_exercises: [{ id: 2078, name: "Sit-Up" }],
    }));
    expect(component.exercise_prescriptions.map((ep) => ({
      name: ep.source_name,
      id: ep.source_exercise_id,
    }))).toEqual([
      { name: "Sit-Up", id: "2078" },
      { name: "Burpee", id: null },
    ]);
  });

  it("does not add a stale selected exercise that is absent from the raw text", () => {
    const component = circuitComponent(circuitSource({
      name: "Sit-Up + Double Under",
      info: "Sit-Up\nDouble Under*",
      selected_exercises: [
        { id: 2078, name: "Sit-Up" },
        { id: 11447, name: "Double Unders" },
        { id: 999, name: "Bench Press" },
      ],
    }));
    expect(component.exercise_prescriptions.map((ep) => ep.source_name)).toEqual([
      "Sit-Up",
      "Double Unders",
    ]);
  });

  it("falls back to unresolved candidates when selected_exercises is absent", () => {
    const component = circuitComponent(circuitSource({
      name: "Bodyweight trio",
      info: "5 Pushups / 10 Pullups / 10 XYZ",
    }));
    expect(component.exercise_prescriptions.map((ep) => ep.source_name)).toEqual([
      "Pushups",
      "Pullups",
      "XYZ",
    ]);
    expect(component.exercise_prescriptions.every((ep) => ep.source_exercise_id === null)).toBe(true);
  });

  it("does not turn protocol or note lines into prescriptions and keeps info intact", () => {
    const info = "AMRAP 10\nPush-Up\nRest\n*breathe";
    const source = circuitSource({
      name: "AMRAP",
      info,
      selected_exercises: [{ id: 1, name: "Push-Up" }],
    });
    const canonical = translateTrueCoachProgram(source);
    const component = canonical.program.days[0].workouts[0].components[0];
    expect(component.raw_instructions).toBe(info);
    expect(component.exercise_prescriptions.map((ep) => ep.source_name)).toEqual(["Push-Up"]);
  });
});
