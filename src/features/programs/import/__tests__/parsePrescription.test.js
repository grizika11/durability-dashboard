import { describe, expect, it } from "vitest";
import { parsePrescription } from "../parsePrescription";

describe("parsePrescription", () => {
  it.each([
    ["3x10", 3, { kind: "reps", value: 10, nested: null, unit: null }],
    ["3x45s", 3, { kind: "duration", value: 45, nested: null, unit: "s" }],
    ["3x10y", 3, { kind: "distance", value: 10, nested: null, unit: "y" }],
    ["3x40y", 3, { kind: "distance", value: 40, nested: null, unit: "y" }],
  ])("parses compact targets: %s", (raw, sets, expectedTarget) => {
    expect(parsePrescription(raw)).toMatchObject({ raw, parse_status: "parsed", sets, target: expectedTarget });
  });

  it("parses nested timed work without inventing its meaning", () => {
    expect(parsePrescription("3x (2x15s)")).toMatchObject({
      parse_status: "parsed",
      sets: 3,
      target: { kind: "duration", value: null, unit: null, nested: { count: 2, kind: "duration", value: 15, unit: "s" } },
    });
  });

  it("parses side, rest, and load guidance while retaining raw text", () => {
    const result = parsePrescription("3x8 | Reps/side | Start at 25-35 lb | Rest 5s between reps | Feel this in core & shoulders");
    expect(result).toMatchObject({
      raw: "3x8 | Reps/side | Start at 25-35 lb | Rest 5s between reps | Feel this in core & shoulders",
      parse_status: "parsed",
      sets: 3,
      target: { kind: "reps", value: 8 },
      side: { scope: "per_side" },
      load: { kind: "weight", min: 25, max: 35, unit: "lb", qualifier: "start at" },
      rest: { scope: "between_reps", seconds: 5 },
      cues: "Feel this in core & shoulders",
      unparsed_segments: [],
    });
  });

  it("parses alternate sides and DB ranges while retaining setup text", () => {
    const result = parsePrescription("3x12 | 2 DB (15-25 lb to start) | Alternate sides");
    expect(result).toMatchObject({
      parse_status: "parsed",
      side: { scope: "alternating" },
      load: { kind: "weight", min: 15, max: 25, unit: "lb", qualifier: "to start" },
    });
    expect(result.equipment_setup).toContain("2 DB");
  });

  it("keeps ordinary parenthesized DB ranges unqualified", () => {
    expect(parsePrescription("3x10 | 2 DB (20-30 lb)").load).toMatchObject({
      min: 20, max: 30, unit: "lb", qualifier: null,
    });
  });

  it("recognizes Start @ ranges", () => {
    expect(parsePrescription("3x12 | Start @ 5-15 lb").load).toMatchObject({
      min: 5, max: 15, unit: "lb", qualifier: "start at",
    });
  });

  it("parses tempo language", () => {
    expect(parsePrescription("3x8 | *NOTE: Lower for 3s").tempo).toMatchObject({ eccentric_s: 3, raw: "*NOTE: Lower for 3s" });
    expect(parsePrescription("3x8 | *NOTE: Return for 3s").tempo).toMatchObject({ concentric_s: 3 });
    expect(parsePrescription("3x10 | Tempo: 3s hold at top/3s down").tempo).toMatchObject({ pause_top_s: 3, eccentric_s: 3 });
  });

  it("keeps equipment/setup segments in source order", () => {
    expect(parsePrescription("3x10 | Red or blue band | Pad | Feel this in core & shoulders")).toMatchObject({
      equipment_setup: "Red or blue band | Pad",
      cues: "Feel this in core & shoulders",
    });
  });

  it("returns partial or raw data rather than throwing for unknown inputs", () => {
    expect(parsePrescription("3x10 | Moonwalking only")).toMatchObject({
      parse_status: "partial",
      unparsed_segments: ["Moonwalking only"],
    });
    expect(parsePrescription("Coach decides")).toMatchObject({
      raw: "Coach decides",
      parse_status: "raw",
      unparsed_segments: ["Coach decides"],
    });
    expect(parsePrescription(null)).toMatchObject({ raw: "", parse_status: "raw" });
  });

  it("is deterministic and does not mutate callers' string values", () => {
    const raw = "3x10 | Rope (Short) | Start at 25-35 lb";
    expect(parsePrescription(raw)).toEqual(parsePrescription(raw));
    expect(raw).toBe("3x10 | Rope (Short) | Start at 25-35 lb");
  });
});
