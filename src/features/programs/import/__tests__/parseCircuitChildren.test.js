import { describe, expect, it } from "vitest";
import { parseCircuitChildren } from "../parseCircuitChildren";

const SITUP_INFO = "50-40-30-20-10\nSit-Up\nDouble Under*\n\n*sub 1x tuck jumps or 2x  jumping jacks";
const SITUP_SELECTED = [
  { id: 2078, name: "Sit-Up" },
  { id: 11447, name: "Double Unders" },
];

describe("parseCircuitChildren", () => {
  it("creates candidates from multiline circuit instructions without movement IDs", () => {
    const result = parseCircuitChildren("5 Pushups\n10 Pullups\n10 XYZ");

    expect(result).toEqual({
      children: [
        { source_line_number: 1, raw: "5 Pushups", source_name: "Pushups", source_exercise_id: null, prescription: expect.objectContaining({ raw: "5 Pushups", sets: 1, target: expect.objectContaining({ kind: "reps", value: 5 }) }) },
        { source_line_number: 2, raw: "10 Pullups", source_name: "Pullups", source_exercise_id: null, prescription: expect.objectContaining({ raw: "10 Pullups", sets: 1, target: expect.objectContaining({ kind: "reps", value: 10 }) }) },
        { source_line_number: 3, raw: "10 XYZ", source_name: "XYZ", source_exercise_id: null, prescription: expect.objectContaining({ raw: "10 XYZ", sets: 1, target: expect.objectContaining({ kind: "reps", value: 10 }) }) },
      ],
      issues: [],
    });
  });

  it("parses slash-separated circuits with no selected exercises", () => {
    const result = parseCircuitChildren("5 Pushups / 10 Pullups / 10 XYZ");
    expect(result.children.map((child) => child.source_name)).toEqual([
      "Pushups",
      "Pullups",
      "XYZ",
    ]);
    expect(result.children.every((child) => child.source_exercise_id === null)).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("preserves malformed lines as candidate data and issues", () => {
    const result = parseCircuitChildren("5 Pushups\nJust move\n\n10 Pullups");
    expect(result.children[1]).toMatchObject({ source_line_number: 2, raw: "Just move", source_name: "Just move" });
    expect(result.issues).toContainEqual(expect.objectContaining({ code: "UNPARSED_CIRCUIT_LINE", source_id: "2" }));
  });

  it("returns an issue for non-string circuit instructions", () => {
    expect(parseCircuitChildren(null)).toEqual({
      children: [],
      issues: [expect.objectContaining({ code: "INVALID_CIRCUIT_TEXT", severity: "error" })],
    });
  });

  it("keeps Sit-Up + Double Under scheme and notes out of the exercise list", () => {
    const result = parseCircuitChildren(SITUP_INFO, SITUP_SELECTED);

    expect(result.children).toHaveLength(2);
    expect(result.children.map((child) => child.source_name)).toEqual([
      "Sit-Up",
      "Double Unders",
    ]);
    expect(result.children.map((child) => child.source_exercise_id)).toEqual([
      "2078",
      "11447",
    ]);
    expect(result.children.every((child) => child.prescription.raw === "")).toBe(true);
    expect(result.children.map((child) => child.source_name).join(" ")).not.toMatch(/50-40-30-20-10|tuck jumps/);
    expect(result.issues).toEqual([]);
  });

  it("parses dose-prefixed exercises such as 7 x Push-Up", () => {
    const result = parseCircuitChildren("7 x Push-Up", [{ id: 9, name: "Push-Up" }]);
    expect(result.children).toEqual([
      expect.objectContaining({
        source_name: "Push-Up",
        source_exercise_id: "9",
        prescription: expect.objectContaining({
          raw: "7 x Push-Up",
          sets: 1,
          target: expect.objectContaining({ kind: "reps", value: 7 }),
        }),
      }),
    ]);
  });

  it("keeps a raw-text exercise that selected_exercises omitted", () => {
    const result = parseCircuitChildren(
      "Sit-Up\nBurpee",
      [{ id: 2078, name: "Sit-Up" }],
    );
    expect(result.children.map((child) => ({
      name: child.source_name,
      id: child.source_exercise_id,
    }))).toEqual([
      { name: "Sit-Up", id: "2078" },
      { name: "Burpee", id: null },
    ]);
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: "UNRESOLVED_CIRCUIT_EXERCISE",
      source_id: "2",
    }));
  });

  it("does not synthesize a stale selected exercise missing from the raw text", () => {
    const result = parseCircuitChildren(
      SITUP_INFO,
      [...SITUP_SELECTED, { id: 999, name: "Bench Press" }],
    );
    expect(result.children.map((child) => child.source_name)).toEqual([
      "Sit-Up",
      "Double Unders",
    ]);
    expect(result.children.some((child) => child.source_name === "Bench Press")).toBe(false);
  });

  it("never emits protocol or note lines as exercise prescriptions", () => {
    const result = parseCircuitChildren(
      "AMRAP 12\n3 rounds\nStation 1\nPush-Up\nRest 1:00\n*scale as needed",
    );
    expect(result.children.map((child) => child.source_name)).toEqual(["Push-Up"]);
  });

  it.each([
    ["21min AMRAP"],
    ["5 RFT"],
    ["8 RFT"],
    ["10 RFT"],
    ["1:00 at each station:"],
    ["Max Reps in 20min"],
  ])("does not treat protocol header %s as an exercise", (header) => {
    const result = parseCircuitChildren(`${header}\nPush-Up`);
    expect(result.children.map((child) => child.source_name)).toEqual(["Push-Up"]);
    expect(result.children.some((child) => child.source_name === header)).toBe(false);
  });

  it.each([
    ["400m Run", "Run", { kind: "distance", value: 400, unit: "m" }, { id: 1, name: "Run" }],
    ["40s x Plank", "Plank", { kind: "duration", value: 40, unit: "s" }, { id: 2, name: "Plank" }],
    ["10RL x RFE Split Squat", "RFE Split Squat", { kind: "reps", value: 10 }, { id: 3, name: "RFE Split Squat" }],
    ["15R Step Up", "Step Up", { kind: "reps", value: 15 }, { id: 4, name: "Step Up" }],
    ["30s R Side Bridge", "Side Bridge", { kind: "duration", value: 30, unit: "s" }, { id: 5, name: "Side Bridge" }],
  ])("strips dose prefix from %s", (line, sourceName, target, selected) => {
    const result = parseCircuitChildren(line, [selected]);
    expect(result.children).toHaveLength(1);
    expect(result.children[0].source_name).toBe(sourceName);
    expect(result.children[0].source_exercise_id).toBe(String(selected.id));
    expect(result.children[0].source_name).not.toMatch(/^\d/);
    expect(result.children[0].prescription).toMatchObject({
      raw: line,
      parse_status: expect.stringMatching(/parsed|partial/),
      target: expect.objectContaining(target),
    });
  });

  it("keeps 10RL per-side and leaves 15R/15L as unilateral Step Up", () => {
    const rl = parseCircuitChildren("10RL x RFE Split Squat");
    expect(rl.children[0].source_name).toBe("RFE Split Squat");
    expect(rl.children[0].prescription.side).toEqual({ scope: "per_side" });
    expect(rl.children[0].prescription.raw).toBe("10RL x RFE Split Squat");

    const right = parseCircuitChildren("15R Step Up", [{ id: 4, name: "Step Up" }]);
    expect(right.children[0].source_name).toBe("Step Up");
    expect(right.children[0].source_exercise_id).toBe("4");
    expect(right.children[0].prescription.side).not.toEqual({ scope: "per_side" });
    expect(right.children[0].prescription.raw).toBe("15R Step Up");
    expect(right.children[0].prescription.unparsed_segments).toContain("R");

    const left = parseCircuitChildren("15L Step Up", [{ id: 4, name: "Step Up" }]);
    expect(left.children[0].source_name).toBe("Step Up");
    expect(left.children[0].source_exercise_id).toBe("4");
    expect(left.children[0].prescription.side).not.toEqual({ scope: "per_side" });
    expect(left.children[0].prescription.raw).toBe("15L Step Up");
    expect(left.children[0].prescription.unparsed_segments).toContain("L");
  });

  it.each([
    ["Run 400m", "Run", { kind: "distance", value: 400, unit: "m" }, { id: 6, name: "Run" }],
    ["10 Bench Press 135#", "Bench Press", { kind: "reps", value: 10 }, { id: 7, name: "Bench Press" }],
    ["10 Power Clean 135#", "Power Clean", { kind: "reps", value: 10 }, { id: 8, name: "Power Clean" }],
  ])("strips suffix dose from %s", (line, sourceName, target, selected) => {
    const result = parseCircuitChildren(line, [selected]);
    expect(result.children).toHaveLength(1);
    expect(result.children[0].source_name).toBe(sourceName);
    expect(result.children[0].source_exercise_id).toBe(String(selected.id));
    expect(result.children[0].prescription.raw).toBe(line);
    expect(result.children[0].prescription.target).toMatchObject(target);
  });

  it("keeps 135# as structured load on suffix-form barbell lines", () => {
    const result = parseCircuitChildren("10 Bench Press 135#");
    expect(result.children[0].source_name).toBe("Bench Press");
    expect(result.children[0].prescription.load).toMatchObject({
      kind: "weight",
      value: 135,
      unit: "lb",
      text: "135#",
    });
  });

  it("does not strip numbers that are part of an ordinary exercise name", () => {
    const result = parseCircuitChildren("TRX 1-Leg RDL");
    expect(result.children[0].source_name).toBe("TRX 1-Leg RDL");
    expect(result.children[0].prescription.raw).toBe("");
  });
});
