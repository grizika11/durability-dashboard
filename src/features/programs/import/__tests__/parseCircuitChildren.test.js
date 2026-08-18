import { describe, expect, it } from "vitest";
import { parseCircuitChildren } from "../parseCircuitChildren";

describe("parseCircuitChildren", () => {
  it("creates candidates from multiline circuit instructions without movement IDs", () => {
    const result = parseCircuitChildren("5 Pushups\n10 Pullups\n10 XYZ");

    expect(result).toEqual({
      children: [
        { source_line_number: 1, raw: "5 Pushups", source_name: "Pushups", prescription: expect.objectContaining({ raw: "5 Pushups", sets: 1, target: expect.objectContaining({ kind: "reps", value: 5 }) }) },
        { source_line_number: 2, raw: "10 Pullups", source_name: "Pullups", prescription: expect.objectContaining({ raw: "10 Pullups", sets: 1, target: expect.objectContaining({ kind: "reps", value: 10 }) }) },
        { source_line_number: 3, raw: "10 XYZ", source_name: "XYZ", prescription: expect.objectContaining({ raw: "10 XYZ", sets: 1, target: expect.objectContaining({ kind: "reps", value: 10 }) }) },
      ],
      issues: [],
    });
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
});
