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
});
