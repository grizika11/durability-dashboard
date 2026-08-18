import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXERCISE_PRESCRIPTION,
  FORMAT_VERSION,
  addComponentToDay,
  addComponentsToDay,
  componentFromBlock,
  componentFromExercise,
  componentFromWorkout,
  createBlankDraft,
  moveComponent,
  normalizeWorkoutTitle,
  removeComponent,
  reorderWithinDay,
  serializeDraft,
  setDayWorkoutTitle,
  setDraftName,
  isEditablePrescription,
  updateComponentItem,
  updateComponentName,
  removeComponentItem,
  reorderComponentItems,
  validateDraft,
} from "../calendarDraftModel";

const exercise = {
  movement_id: 42,
  name: "Back Squat",
  description: null,
};

const block = {
  movement_block_id: 101,
  source_program_id: 6,
  source_workout_id: 11,
  component_type: "linked_set",
  component_name: "Squat + Lunge",
  description: null,
  items: [
    {
      movement_id: 42,
      movement_name: "Back Squat",
      order_index: 0,
      prescription: { ...DEFAULT_EXERCISE_PRESCRIPTION, sets: 4 },
    },
    {
      movement_id: 43,
      movement_name: "Reverse Lunge",
      order_index: 1,
      prescription: DEFAULT_EXERCISE_PRESCRIPTION,
    },
  ],
};

const workout = {
  program_workout_id: 11,
  program_id: 6,
  title: "Lower Power",
  blocks: [
    {
      movement_block_id: 101,
      component_type: "linked_set",
      name: "Squat + Lunge",
      description: null,
      items: block.items,
    },
    {
      movement_block_id: 102,
      component_type: "single",
      name: "Romanian Deadlift",
      description: null,
      items: [
        {
          movement_id: 44,
          movement_name: "Romanian Deadlift",
          order_index: 0,
          prescription: DEFAULT_EXERCISE_PRESCRIPTION,
        },
      ],
    },
  ],
};

describe("calendarDraftModel v2", () => {
  it("creates format_version 2 blank drafts", () => {
    expect(createBlankDraft("Test").format_version).toBe(2);
    expect(FORMAT_VERSION).toBe(2);
  });

  it("componentFromExercise applies the C2 default prescription", () => {
    const component = componentFromExercise(exercise);
    expect(component.component_type).toBe("single");
    expect(component.origin.kind).toBe("exercise");
    expect(component.items).toHaveLength(1);
    expect(component.items[0].movement_id).toBe(42);
    expect(component.items[0].prescription).toEqual(DEFAULT_EXERCISE_PRESCRIPTION);
  });

  it("componentFromBlock copies items", () => {
    const component = componentFromBlock(block);
    expect(component.component_type).toBe("linked_set");
    expect(component.items).toHaveLength(2);
    expect(component.origin.movement_block_id).toBe(101);
    expect(component.items[0].prescription.sets).toBe(4);
  });

  it("componentFromWorkout expands into N components", () => {
    const components = componentFromWorkout(workout);
    expect(components).toHaveLength(2);
    expect(components.map((c) => c.name)).toEqual(["Squat + Lunge", "Romanian Deadlift"]);
    expect(components.every((c) => c.origin.kind === "workout")).toBe(true);
  });

  it("addComponentToDay honors insertAt", () => {
    let draft = createBlankDraft("Test");
    draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
    draft = addComponentToDay(
      draft,
      1,
      componentFromExercise({ movement_id: 99, name: "Inserted" }),
      0,
    );
    expect(draft.days[0].component_instances.map((i) => i.name)).toEqual([
      "Inserted",
      "Back Squat",
    ]);
    expect(draft.days[0].component_instances.map((i) => i.position)).toEqual([1, 2]);
  });

  it("addComponentsToDay places a workout expansion contiguously", () => {
    let draft = createBlankDraft("Test");
    draft = addComponentsToDay(draft, 2, componentFromWorkout(workout), 0);
    expect(draft.days[1].component_instances).toHaveLength(2);
    expect(draft.days[1].component_instances.map((i) => i.position)).toEqual([1, 2]);
  });

  it("serializeDraft emits the frozen C1 shape", () => {
    let draft = addComponentToDay(createBlankDraft("  Week 1  "), 1, componentFromExercise(exercise));
    draft = setDayWorkoutTitle(draft, 1, "Lower Power");
    const serialized = serializeDraft(draft);
    expect(serialized).toMatchObject({
      format_version: 2,
      name: "Week 1",
    });
    expect(serialized.days).toHaveLength(7);
    const inst = serialized.days[0].component_instances[0];
    expect(inst).toMatchObject({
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
    });
    expect(inst.items[0]).toMatchObject({
      movement_id: 42,
      movement_name: "Back Squat",
      order_index: 0,
    });
    expect(inst.items[0].prescription).toEqual(DEFAULT_EXERCISE_PRESCRIPTION);
  });

  it("validateDraft rejects v1 payloads", () => {
    const v1 = {
      format_version: 1,
      name: "Old",
      days: createBlankDraft("x").days,
    };
    const result = validateDraft(v1);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => /format_version must be 2/.test(e))).toBe(true);
  });

  it("preserves mid-word spaces while editing name and title", () => {
    let draft = addComponentToDay(createBlankDraft("Test"), 1, componentFromExercise(exercise));
    draft = setDraftName(draft, "Strength ");
    draft = setDayWorkoutTitle(draft, 1, "Lower ");
    expect(draft.name).toBe("Strength ");
    expect(draft.days[0].workout_title).toBe("Lower ");
    const serialized = serializeDraft(draft);
    expect(serialized.name).toBe("Strength");
    expect(serialized.days[0].workout_title).toBe("Lower");
  });

  it("normalizes reorder positions stably", () => {
    let draft = createBlankDraft("Test");
    draft = addComponentToDay(draft, 2, componentFromExercise(exercise));
    draft = addComponentToDay(
      draft,
      2,
      componentFromExercise({ movement_id: 7, name: "Other" }),
    );
    const [first, second] = draft.days[1].component_instances;
    draft = reorderWithinDay(draft, 2, [second.instance_id, first.instance_id]);
    expect(draft.days[1].component_instances.map((i) => i.instance_id)).toEqual([
      second.instance_id,
      first.instance_id,
    ]);
    expect(draft.days[1].component_instances.map((i) => i.position)).toEqual([1, 2]);
  });

  it("preserves instance identity across days", () => {
    let draft = addComponentToDay(createBlankDraft("Test"), 1, componentFromExercise(exercise));
    const id = draft.days[0].component_instances[0].instance_id;
    draft = moveComponent(draft, id, 3);
    expect(draft.days[0].component_instances).toHaveLength(0);
    expect(draft.days[2].component_instances[0].instance_id).toBe(id);
  });

  it("removing a component does not affect other placements", () => {
    let draft = createBlankDraft("Test");
    draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
    draft = addComponentToDay(
      draft,
      1,
      componentFromExercise({ movement_id: 7, name: "Other" }),
    );
    const keep = draft.days[0].component_instances[1].instance_id;
    const remove = draft.days[0].component_instances[0].instance_id;
    draft = removeComponent(draft, remove);
    expect(draft.days[0].component_instances).toHaveLength(1);
    expect(draft.days[0].component_instances[0].instance_id).toBe(keep);
    expect(draft.days[0].component_instances[0].position).toBe(1);
  });

  it("serialization always creates seven ordered days", () => {
    const serialized = serializeDraft(
      addComponentToDay(createBlankDraft("Test"), 5, componentFromExercise(exercise)),
    );
    expect(serialized.days).toHaveLength(7);
    expect(serialized.days.map((d) => d.day_number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("normalizes empty-day titles to null and blank non-empty titles to Day N", () => {
    expect(normalizeWorkoutTitle("Anything", 1, false)).toBeNull();
    expect(normalizeWorkoutTitle("  ", 3, true)).toBe("Day 3");
    expect(normalizeWorkoutTitle(null, 4, true)).toBe("Day 4");
  });

  it("serializeDraft is idempotent on its own output", () => {
    let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
    draft = setDayWorkoutTitle(draft, 1, "Lower Power");
    const once = serializeDraft(draft);
    const twice = serializeDraft(once);
    expect(twice).toEqual(once);
    expect(validateDraft(once).ok).toBe(true);
  });

  it("updateComponentItem edits sets/reps/rest without touching movement_id", () => {
    let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
    const id = draft.days[0].component_instances[0].instance_id;
    draft = updateComponentItem(draft, id, 0, { sets: 4, reps: 8, restSeconds: 90 });
    const item = draft.days[0].component_instances[0].items[0];
    expect(item.movement_id).toBe(42);
    expect(item.prescription.sets).toBe(4);
    expect(item.prescription.target).toEqual({
      kind: "reps",
      value: 8,
      unit: null,
      nested: null,
    });
    expect(item.prescription.rest).toEqual({ scope: "between_sets", seconds: 90 });
  });

  it("refuses to overwrite nested prescriptions", () => {
    let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
    const id = draft.days[0].component_instances[0].instance_id;
    draft.days[0].component_instances[0].items[0].prescription = {
      ...DEFAULT_EXERCISE_PRESCRIPTION,
      target: {
        kind: "duration",
        value: null,
        unit: null,
        nested: { count: 2, kind: "duration", value: 15, unit: "s" },
      },
    };
    expect(
      isEditablePrescription(draft.days[0].component_instances[0].items[0].prescription),
    ).toBe(false);
    expect(() => updateComponentItem(draft, id, 0, { reps: 8 })).toThrow(/not safely editable/);
  });

  it("updateComponentItem edits flat duration without switching kind", () => {
    let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
    const id = draft.days[0].component_instances[0].instance_id;
    draft.days[0].component_instances[0].items[0].prescription = {
      ...DEFAULT_EXERCISE_PRESCRIPTION,
      sets: 3,
      target: { kind: "duration", value: 45, unit: "s", nested: null },
    };
    expect(
      isEditablePrescription(draft.days[0].component_instances[0].items[0].prescription),
    ).toBe(true);
    draft = updateComponentItem(draft, id, 0, { durationSeconds: 60, sets: 2 });
    const item = draft.days[0].component_instances[0].items[0];
    expect(item.prescription.sets).toBe(2);
    expect(item.prescription.target).toEqual({
      kind: "duration",
      value: 60,
      unit: "s",
      nested: null,
    });
  });

  it("refuses reps patch on flat duration and duration patch on reps", () => {
    let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
    const id = draft.days[0].component_instances[0].instance_id;
    draft.days[0].component_instances[0].items[0].prescription = {
      ...DEFAULT_EXERCISE_PRESCRIPTION,
      target: { kind: "duration", value: 45, unit: "s", nested: null },
    };
    expect(() => updateComponentItem(draft, id, 0, { reps: 12 })).toThrow(/converting kind/);
    draft.days[0].component_instances[0].items[0].prescription = {
      ...DEFAULT_EXERCISE_PRESCRIPTION,
      target: { kind: "reps", value: 10, unit: null, nested: null },
    };
    expect(() => updateComponentItem(draft, id, 0, { durationSeconds: 30 })).toThrow(
      /converting kind/,
    );
  });

  it("updateComponentName / removeComponentItem / reorderComponentItems", () => {
    let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
    const id = draft.days[0].component_instances[0].instance_id;
    draft = updateComponentName(draft, id, "Power Pair");
    expect(draft.days[0].component_instances[0].name).toBe("Power Pair");
    draft = reorderComponentItems(draft, id, [1, 0]);
    expect(draft.days[0].component_instances[0].items.map((i) => i.movement_id)).toEqual([
      43, 42,
    ]);
    expect(draft.days[0].component_instances[0].items.map((i) => i.order_index)).toEqual([
      0, 1,
    ]);
    draft = removeComponentItem(draft, id, 0);
    expect(draft.days[0].component_instances[0].items).toHaveLength(1);
    expect(draft.days[0].component_instances[0].items[0].order_index).toBe(0);
  });
});
