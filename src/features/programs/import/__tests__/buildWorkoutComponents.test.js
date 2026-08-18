import { describe, expect, it } from "vitest";
import { buildWorkoutComponents } from "../buildWorkoutComponents";

function item(id, position, overrides = {}) {
  return {
    id,
    position,
    name: `Exercise ${id}`,
    info: "3x10",
    linked: false,
    is_circuit: false,
    ...overrides,
  };
}

describe("buildWorkoutComponents", () => {
  it("sorts unsorted source items by position and makes standalone components", () => {
    const result = buildWorkoutComponents([
      item("item-2", 2),
      item("item-1", 1),
    ]);

    expect(result.components).toMatchObject([
      { type: "single", position: 1, source_item_ids: ["item-1"] },
      { type: "single", position: 2, source_item_ids: ["item-2"] },
    ]);
    expect(result.issues).toEqual([]);
  });

  it("reconstructs a linked true to false pair", () => {
    const result = buildWorkoutComponents([
      item("item-b", 2, { linked: false }),
      item("item-a", 1, { linked: true }),
    ]);

    expect(result).toMatchObject({
      components: [{
        type: "linked_set",
        position: 1,
        source_item_ids: ["item-a", "item-b"],
      }],
      issues: [],
    });
  });

  it("reconstructs a linked true to true to false chain", () => {
    const result = buildWorkoutComponents([
      item("item-3", 3, { linked: false }),
      item("item-1", 1, { linked: true }),
      item("item-2", 2, { linked: true }),
    ]);

    expect(result.components).toMatchObject([{
      type: "linked_set",
      source_item_ids: ["item-1", "item-2", "item-3"],
    }]);
    expect(result.issues).toEqual([]);
  });

  it("gives circuit status precedence and preserves its raw source item", () => {
    const circuit = item("circuit-1", 1, {
      linked: true,
      is_circuit: true,
      info: "5 Pushups\\n10 Pullups\\n10 XYZ",
    });
    const result = buildWorkoutComponents([circuit]);

    expect(result.components).toEqual([{
      type: "circuit",
      position: 1,
      source_item_ids: ["circuit-1"],
      source_items: [circuit],
    }]);
  });

  it("reports missing positions without dropping the item", () => {
    const result = buildWorkoutComponents([item("item-missing", null)]);

    expect(result.components).toMatchObject([{
      type: "single",
      position: null,
      source_item_ids: ["item-missing"],
    }]);
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: "MISSING_ITEM_POSITION",
      severity: "error",
      source_id: "item-missing",
    }));
  });

  it("reports duplicate item positions but accounts for both items", () => {
    const result = buildWorkoutComponents([
      item("item-a", 2),
      item("item-b", 2),
    ]);

    expect(result.components.map((component) => component.source_item_ids)).toEqual([
      ["item-a"],
      ["item-b"],
    ]);
    expect(result.issues.filter((entry) => entry.code === "DUPLICATE_ITEM_POSITION")).toHaveLength(2);
  });

  it("reports a dangling linked item while retaining it in a linked component", () => {
    const result = buildWorkoutComponents([item("item-a", 1, { linked: true })]);

    expect(result.components).toMatchObject([{
      type: "linked_set",
      source_item_ids: ["item-a"],
    }]);
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: "DANGLING_LINKED_ITEM",
      severity: "error",
      source_id: "item-a",
    }));
  });

  it("is deterministic and does not mutate source items", () => {
    const source = [
      item("item-b", 2, { linked: false }),
      item("item-a", 1, { linked: true }),
    ];
    const before = structuredClone(source);

    expect(buildWorkoutComponents(source)).toEqual(buildWorkoutComponents(source));
    expect(source).toEqual(before);
  });
});

