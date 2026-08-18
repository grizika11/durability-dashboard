import { describe, expect, it } from "vitest";
import { draftFingerprint } from "../draftFingerprint";

describe("draftFingerprint", () => {
  it("fingerprints key-reordered payloads identically", () => {
    const a = {
      format_version: 2,
      name: "Week 1",
      days: [
        {
          day_number: 1,
          workout_title: "Lower",
          component_instances: [
            {
              instance_id: "abc",
              position: 1,
              component_type: "single",
              name: "Back Squat",
              description: null,
              origin: {
                kind: "exercise",
                movement_block_id: null,
                program_id: null,
                program_workout_id: null,
              },
              items: [
                {
                  movement_id: 42,
                  movement_name: "Back Squat",
                  order_index: 0,
                  prescription: { sets: 3, target: { kind: "reps", value: 10 } },
                },
              ],
            },
          ],
        },
      ],
    };

    // Same data, keys shuffled the way Postgres jsonb often emits them.
    const b = {
      days: [
        {
          component_instances: [
            {
              items: [
                {
                  prescription: { target: { value: 10, kind: "reps" }, sets: 3 },
                  order_index: 0,
                  movement_name: "Back Squat",
                  movement_id: 42,
                },
              ],
              origin: {
                program_workout_id: null,
                program_id: null,
                movement_block_id: null,
                kind: "exercise",
              },
              description: null,
              name: "Back Squat",
              component_type: "single",
              position: 1,
              instance_id: "abc",
            },
          ],
          workout_title: "Lower",
          day_number: 1,
        },
      ],
      name: "Week 1",
      format_version: 2,
    };

    expect(draftFingerprint(a)).toBe(draftFingerprint(b));
  });

  it("changes when content differs", () => {
    const base = { format_version: 2, name: "A", days: [] };
    const changed = { format_version: 2, name: "B", days: [] };
    expect(draftFingerprint(base)).not.toBe(draftFingerprint(changed));
  });

  it("handles null payload", () => {
    expect(draftFingerprint(null)).toBe("null");
  });
});
