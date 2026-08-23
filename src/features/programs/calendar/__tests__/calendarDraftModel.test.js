import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXERCISE_PRESCRIPTION,
  FORMAT_VERSION,
  absorbComponentIntoComponent,
  addComponentToDay,
  addComponentsToDay,
  addExerciseToComponent,
  addWeek,
  componentFromBlock,
  componentFromExercise,
  componentFromWorkout,
  createBlankDraft,
  dayInWeek,
  duplicateWeek,
  extractItemToDay,
  moveComponent,
  moveItemToComponent,
  normalizeWorkoutTitle,
  removeComponent,
  removeWeek,
  reorderWithinDay,
  serializeDraft,
  setDayWorkoutTitle,
  setDraftName,
  formatPrescriptionSummary,
  itemPrescriptionSummary,
  groupContextAt,
  groupDayInstances,
  isEditablePrescription,
  moveComponents,
  removeComponents,
  summarizeDraft,
  updateComponentItem,
  updateComponentName,
  removeComponentItem,
  reorderComponentItems,
  validateDraft,
  weekCount,
  weekNumberOfDay,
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
    // Multi-week drafts default blank titles week-qualified, matching the backend.
    expect(normalizeWorkoutTitle(null, 9, true, 14)).toBe("Week 2 · Day 2");
    expect(normalizeWorkoutTitle(null, 3, true, 14)).toBe("Week 1 · Day 3");
    expect(normalizeWorkoutTitle("Custom", 9, true, 14)).toBe("Custom");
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

  describe("prescription notes", () => {
    it("updateComponentItem note patch sets prescription.note without touching dose", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const id = draft.days[0].component_instances[0].instance_id;
      const before = structuredClone(draft.days[0].component_instances[0].items[0].prescription);
      draft = updateComponentItem(draft, id, 0, { note: "  Keep chest up  " });
      const rx = draft.days[0].component_instances[0].items[0].prescription;
      expect(rx.note).toBe("Keep chest up");
      expect(rx.sets).toBe(before.sets);
      expect(rx.target).toEqual(before.target);
      expect(rx.rest).toEqual(before.rest);
    });

    it("empty-string note patch removes the note key", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = updateComponentItem(draft, id, 0, { note: "Cue" });
      expect(draft.days[0].component_instances[0].items[0].prescription.note).toBe("Cue");
      draft = updateComponentItem(draft, id, 0, { note: "" });
      expect(draft.days[0].component_instances[0].items[0].prescription).not.toHaveProperty("note");
    });

    it("truncates a 600-character note to 500", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = updateComponentItem(draft, id, 0, { note: "a".repeat(600) });
      expect(draft.days[0].component_instances[0].items[0].prescription.note).toBe("a".repeat(500));
    });

    it("preserves note through a subsequent sets/reps patch", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = updateComponentItem(draft, id, 0, { note: "Brace" });
      draft = updateComponentItem(draft, id, 0, { sets: 5, reps: 6 });
      const rx = draft.days[0].component_instances[0].items[0].prescription;
      expect(rx.note).toBe("Brace");
      expect(rx.sets).toBe(5);
      expect(rx.target).toEqual({
        kind: "reps",
        value: 6,
        unit: null,
        nested: null,
      });
    });

    it("sets note on a non-editable prescription without altering other fields", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const id = draft.days[0].component_instances[0].instance_id;
      const nestedRx = {
        raw: "3x(10+10+10) rest-pause",
        parse_status: "raw",
        sets: 3,
        target: {
          kind: "reps",
          value: null,
          unit: null,
          nested: [{ kind: "reps", value: 10 }],
        },
        side: null,
        load: null,
        tempo: null,
        rest: { scope: "between_sets", seconds: 60 },
        cues: null,
        equipment_setup: null,
        unparsed_segments: [],
      };
      draft.days[0].component_instances[0].items[0].prescription = structuredClone(nestedRx);
      expect(
        isEditablePrescription(draft.days[0].component_instances[0].items[0].prescription),
      ).toBe(false);
      draft = updateComponentItem(draft, id, 0, { note: "Pause at the bottom" });
      expect(draft.days[0].component_instances[0].items[0].prescription).toEqual({
        ...nestedRx,
        note: "Pause at the bottom",
      });
      expect(() => updateComponentItem(draft, id, 0, { sets: 4 })).toThrow(/not safely editable/);
    });

    it("extractItemToDay keeps the item note", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      const sourceId = draft.days[0].component_instances[0].instance_id;
      draft = updateComponentItem(draft, sourceId, 1, { note: "Drive through the heel" });
      draft = extractItemToDay(draft, sourceId, 1, 2, 0);
      expect(draft.days[1].component_instances[0].items[0].prescription.note).toBe(
        "Drive through the heel",
      );
    });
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

  describe("groupDayInstances", () => {
    it("collapses a contiguous workout drop into one group node", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      const instances = draft.days[0].component_instances;
      const nodes = groupDayInstances(instances);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].group_id).toBe(instances[0].group_id);
      expect(nodes[0].label).toBe("Lower Power");
      expect(nodes[0].firstIndex).toBe(0);
      expect(nodes[0].instances).toHaveLength(2);
      expect(nodes[0].program_workout_id).toBeUndefined();
    });

    it("keeps exercises and lone blocks as singles with instance indices", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = addComponentToDay(draft, 1, componentFromBlock(block));
      const nodes = groupDayInstances(draft.days[0].component_instances);
      expect(nodes.map((n) => n.type)).toEqual(["single", "group", "single"]);
      expect(nodes[0].index).toBe(0);
      expect(nodes[1].firstIndex).toBe(1);
      expect(nodes[2].index).toBe(3);
    });

    it("splits when a foreign component interrupts the run", () => {
      let draft = createBlankDraft("Week");
      const expanded = componentFromWorkout(workout);
      draft = addComponentToDay(draft, 1, expanded[0]);
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      draft = addComponentToDay(draft, 1, expanded[1]);
      const nodes = groupDayInstances(draft.days[0].component_instances);
      // Interrupted runs of length 1 render as singles, not groups.
      expect(nodes.map((n) => n.type)).toEqual(["single", "single", "single"]);
    });

    it("keeps groups from different workouts separate", () => {
      const otherWorkout = {
        ...workout,
        program_workout_id: 12,
        title: "Upper Power",
      };
      let draft = createBlankDraft("Week");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = addComponentsToDay(draft, 1, componentFromWorkout(otherWorkout));
      const nodes = groupDayInstances(draft.days[0].component_instances);
      expect(nodes.map((n) => n.type)).toEqual(["group", "group"]);
      expect(nodes[0].label).toBe("Lower Power");
      expect(nodes[1].label).toBe("Upper Power");
      expect(nodes[0].group_id).not.toBe(nodes[1].group_id);
    });

    it("two drops of the same workout form two separate groups", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      const nodes = groupDayInstances(draft.days[0].component_instances);
      expect(nodes.map((n) => n.type)).toEqual(["group", "group"]);
      expect(nodes[0].instances).toHaveLength(2);
      expect(nodes[1].instances).toHaveLength(2);
      expect(nodes[0].group_id).not.toBe(nodes[1].group_id);
      expect(nodes[0].label).toBe("Lower Power");
      expect(nodes[1].label).toBe("Lower Power");
    });

    it("handles empty and missing lists", () => {
      expect(groupDayInstances([])).toEqual([]);
      expect(groupDayInstances(null)).toEqual([]);
    });
  });

  describe("group membership", () => {
    it("componentFromWorkout stamps one shared group_id and the workout title as group_label", () => {
      const first = componentFromWorkout(workout);
      const second = componentFromWorkout(workout);
      expect(first).toHaveLength(2);
      expect(new Set(first.map((c) => c.group_id)).size).toBe(1);
      expect(first[0].group_id).toBeTruthy();
      expect(first.every((c) => c.group_label === "Lower Power")).toBe(true);
      expect(second[0].group_id).toBeTruthy();
      expect(first[0].group_id).not.toBe(second[0].group_id);
    });

    it("serializeDraft round-trips group_id and group_label", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      draft = addComponentToDay(draft, 1, componentFromBlock(block));
      const serialized = serializeDraft(draft);
      const [w1, w2, ex, bl] = serialized.days[0].component_instances;
      expect(w1.group_id).toBeTruthy();
      expect(w1.group_id).toBe(w2.group_id);
      expect(w1.group_label).toBe("Lower Power");
      expect(w2.group_label).toBe("Lower Power");
      expect(ex.group_id).toBeNull();
      expect(ex.group_label).toBeNull();
      expect(bl.group_id).toBeNull();
      expect(bl.group_label).toBeNull();
      const again = serializeDraft(serialized);
      expect(again.days[0].component_instances.map((i) => ({
        group_id: i.group_id,
        group_label: i.group_label,
      }))).toEqual(
        serialized.days[0].component_instances.map((i) => ({
          group_id: i.group_id,
          group_label: i.group_label,
        })),
      );
    });

    it("inserting an exercise inside a workout group joins the group", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise), 1);
      const instances = draft.days[0].component_instances;
      expect(instances).toHaveLength(3);
      const nodes = groupDayInstances(instances);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].instances).toHaveLength(3);
      const inserted = instances[1];
      expect(inserted.name).toBe("Back Squat");
      expect(inserted.group_id).toBe(nodes[0].group_id);
      expect(inserted.group_label).toBe(nodes[0].label);
    });

    it("adding at a group boundary does not adopt membership", () => {
      let before = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      before = addComponentToDay(before, 1, componentFromExercise(exercise), 0);
      expect(groupDayInstances(before.days[0].component_instances).map((n) => n.type)).toEqual([
        "single",
        "group",
      ]);
      expect(before.days[0].component_instances[0].group_id).toBeNull();
      expect(before.days[0].component_instances[0].group_label).toBeNull();

      let after = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      after = addComponentToDay(after, 1, componentFromExercise(exercise), 2);
      expect(groupDayInstances(after.days[0].component_instances).map((n) => n.type)).toEqual([
        "group",
        "single",
      ]);
      expect(after.days[0].component_instances[2].group_id).toBeNull();
      expect(after.days[0].component_instances[2].group_label).toBeNull();
    });

    it("moveComponent out of a group clears membership and shrinks the group", () => {
      const threeBlockWorkout = {
        ...workout,
        blocks: [
          ...workout.blocks,
          {
            movement_block_id: 103,
            component_type: "single",
            name: "Calf Raise",
            description: null,
            items: [
              {
                movement_id: 45,
                movement_name: "Calf Raise",
                order_index: 0,
                prescription: DEFAULT_EXERCISE_PRESCRIPTION,
              },
            ],
          },
        ],
      };
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(threeBlockWorkout),
      );
      const [g1, g2, g3] = draft.days[0].component_instances;
      expect(groupDayInstances(draft.days[0].component_instances)[0].instances).toHaveLength(3);
      draft = moveComponent(draft, g2.instance_id, 1, 3);
      const instances = draft.days[0].component_instances;
      expect(instances.map((i) => i.instance_id)).toEqual([
        g1.instance_id,
        g3.instance_id,
        g2.instance_id,
      ]);
      expect(instances[2].group_id).toBeNull();
      expect(instances[2].group_label).toBeNull();
      const nodes = groupDayInstances(instances);
      expect(nodes.map((n) => n.type)).toEqual(["group", "single"]);
      expect(nodes[0].instances).toHaveLength(2);
    });

    it("moveComponent into a group adopts membership", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      const [g1, g2, ex] = draft.days[0].component_instances;
      expect(ex.group_id).toBeNull();
      draft = moveComponent(draft, ex.instance_id, 1, 1);
      const instances = draft.days[0].component_instances;
      expect(instances.map((i) => i.instance_id)).toEqual([
        g1.instance_id,
        ex.instance_id,
        g2.instance_id,
      ]);
      expect(instances[1].group_id).toBe(g1.group_id);
      expect(instances[1].group_label).toBe("Lower Power");
      const nodes = groupDayInstances(instances);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].instances).toHaveLength(3);
    });

    it("moveComponent with groupOverride at the start boundary keeps membership and becomes first", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      const [g1, g2] = draft.days[0].component_instances;
      const override = { group_id: g1.group_id, group_label: g1.group_label };
      draft = moveComponent(draft, g2.instance_id, 1, 0, override);
      const instances = draft.days[0].component_instances;
      expect(instances.map((i) => i.instance_id)).toEqual([g2.instance_id, g1.instance_id]);
      expect(instances[0].group_id).toBe(g1.group_id);
      expect(instances[0].group_label).toBe("Lower Power");
      expect(instances[1].group_id).toBe(g1.group_id);
      const nodes = groupDayInstances(instances);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].instances).toHaveLength(2);
      expect(nodes[0].instances[0].instance_id).toBe(g2.instance_id);
    });

    it("moveComponent to its own group's bottom slot stays contiguous past trailing pills", () => {
      // Group [g1, g2] followed by an outside pill. Moving g1 to the group's
      // bottom slot (pre-removal index 2) must land between g2 and the
      // outside pill — not past it, which would fracture the group.
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      const [g1, g2, outside] = draft.days[0].component_instances;
      const override = { group_id: g1.group_id, group_label: g1.group_label };
      draft = moveComponent(draft, g1.instance_id, 1, 2, override);
      const instances = draft.days[0].component_instances;
      expect(instances.map((i) => i.instance_id)).toEqual([
        g2.instance_id,
        g1.instance_id,
        outside.instance_id,
      ]);
      const nodes = groupDayInstances(instances);
      expect(nodes).toHaveLength(2);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].instances).toHaveLength(2);
      expect(nodes[1].type).toBe("single");
    });

    it("moveComponent without override at the start boundary still clears membership", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      const [g1, g2] = draft.days[0].component_instances;
      draft = moveComponent(draft, g2.instance_id, 1, 0);
      const instances = draft.days[0].component_instances;
      expect(instances.map((i) => i.instance_id)).toEqual([g2.instance_id, g1.instance_id]);
      expect(instances[0].group_id).toBeNull();
      expect(instances[0].group_label).toBeNull();
      expect(groupDayInstances(instances).map((n) => n.type)).toEqual(["single", "single"]);
    });

    it("addComponentToDay with groupOverride at the start boundary joins as first member", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      const gid = draft.days[0].component_instances[0].group_id;
      const label = draft.days[0].component_instances[0].group_label;
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise), 0, {
        group_id: gid,
        group_label: label,
      });
      const instances = draft.days[0].component_instances;
      expect(instances[0].name).toBe("Back Squat");
      expect(instances[0].group_id).toBe(gid);
      expect(instances[0].group_label).toBe("Lower Power");
      const nodes = groupDayInstances(instances);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].instances).toHaveLength(3);
      expect(nodes[0].instances[0].instance_id).toBe(instances[0].instance_id);
    });

    it("extractItemToDay with groupOverride joins the group at the start boundary", () => {
      let draft = addComponentsToDay(createBlankDraft("Week"), 1, componentFromWorkout(workout));
      draft = addComponentToDay(draft, 1, componentFromBlock(block));
      const gid = draft.days[0].component_instances[0].group_id;
      const label = draft.days[0].component_instances[0].group_label;
      const sourceId = draft.days[0].component_instances[2].instance_id;
      draft = extractItemToDay(draft, sourceId, 0, 1, 0, {
        group_id: gid,
        group_label: label,
      });
      const instances = draft.days[0].component_instances;
      const created = instances[0];
      expect(created.name).toBe("Back Squat");
      expect(created.group_id).toBe(gid);
      expect(created.group_label).toBe("Lower Power");
      const nodes = groupDayInstances(instances);
      expect(nodes[0].type).toBe("group");
      expect(nodes[0].instances[0].instance_id).toBe(created.instance_id);
    });

    it("groupOverride with nulls forces no membership even strictly inside a group", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      const [g1, g2] = draft.days[0].component_instances;
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise), 1, {
        group_id: null,
        group_label: null,
      });
      const instances = draft.days[0].component_instances;
      expect(instances).toHaveLength(3);
      expect(instances[1].name).toBe("Back Squat");
      expect(instances[1].group_id).toBeNull();
      expect(instances[1].group_label).toBeNull();
      expect(instances[0].group_id).toBe(g1.group_id);
      expect(instances[2].group_id).toBe(g2.group_id);
      expect(groupDayInstances(instances).map((n) => n.type)).toEqual([
        "single",
        "single",
        "single",
      ]);
    });

    it("moveComponents snaps to after a foreign group instead of splitting it", () => {
      let draft = addComponentsToDay(
        createBlankDraft("Week"),
        1,
        componentFromWorkout(workout),
      );
      draft = addComponentsToDay(draft, 2, componentFromWorkout(workout));
      const movingIds = draft.days[0].component_instances.map((i) => i.instance_id);
      const hostIds = draft.days[1].component_instances.map((i) => i.instance_id);
      const next = moveComponents(draft, movingIds, 2, 1);
      expect(next.days[0].component_instances).toHaveLength(0);
      expect(next.days[1].component_instances.map((i) => i.instance_id)).toEqual([
        ...hostIds,
        ...movingIds,
      ]);
      const nodes = groupDayInstances(next.days[1].component_instances);
      expect(nodes.map((n) => n.type)).toEqual(["group", "group"]);
      expect(nodes[0].instances.map((i) => i.instance_id)).toEqual(hostIds);
      expect(nodes[1].instances.map((i) => i.instance_id)).toEqual(movingIds);
      expect(nodes[0].group_id).not.toBe(nodes[1].group_id);
    });
  });

  describe("groupContextAt", () => {
    const member = (id, groupId, label = "Lower Power") => ({
      instance_id: id,
      group_id: groupId,
      group_label: groupId ? label : null,
    });

    it("returns membership when the insertion is strictly inside a run", () => {
      const list = [member("a", "G"), member("b", "G"), member("c", "G")];
      expect(groupContextAt(list, 1)).toEqual({
        group_id: "G",
        group_label: "Lower Power",
      });
      expect(groupContextAt(list, 2)).toEqual({
        group_id: "G",
        group_label: "Lower Power",
      });
    });

    it("returns null at run boundaries", () => {
      const list = [member("a", "G"), member("b", "G"), member("c", null)];
      expect(groupContextAt(list, 0)).toBeNull();
      expect(groupContextAt(list, 2)).toBeNull();
      expect(groupContextAt(list, 3)).toBeNull();
    });

    it("returns null for an empty list", () => {
      expect(groupContextAt([], 0)).toBeNull();
      expect(groupContextAt(null, 0)).toBeNull();
    });

    it("returns null when neighbors have a null group_id", () => {
      const list = [member("a", null), member("b", null)];
      expect(groupContextAt(list, 1)).toBeNull();
    });
  });

  describe("moveComponents", () => {
    it("moves a group to another day preserving order", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = addComponentToDay(draft, 3, componentFromExercise(exercise));
      const ids = draft.days[0].component_instances.map((i) => i.instance_id);
      const next = moveComponents(draft, ids, 3, 0);
      expect(next.days[0].component_instances).toHaveLength(0);
      expect(next.days[2].component_instances.map((i) => i.instance_id)).toEqual([
        ...ids,
        next.days[2].component_instances[2].instance_id,
      ]);
      expect(next.days[2].component_instances.map((i) => i.position)).toEqual([1, 2, 3]);
    });

    it("adjusts the index when moving downward within the same day", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      const [a, b, c] = draft.days[0].component_instances.map((i) => i.instance_id);
      // Move the two workout blocks after the exercise (insertAt = end of list).
      const next = moveComponents(draft, [a, b], 1, 3);
      expect(next.days[0].component_instances.map((i) => i.instance_id)).toEqual([
        c,
        a,
        b,
      ]);
    });
  });

  describe("removeComponents", () => {
    it("removes every listed placement and renormalizes positions", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = addComponentToDay(draft, 1, componentFromBlock(block));
      const ids = draft.days[0].component_instances
        .slice(0, 2)
        .map((inst) => inst.instance_id);
      const next = removeComponents(draft, ids);
      expect(next.days[0].component_instances).toHaveLength(1);
      expect(next.days[0].component_instances[0].position).toBe(1);
      // Original draft untouched.
      expect(draft.days[0].component_instances).toHaveLength(3);
    });

    it("is a no-op clone for an empty id list", () => {
      let draft = createBlankDraft("Week");
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      const next = removeComponents(draft, []);
      expect(next.days[0].component_instances).toHaveLength(1);
      expect(next).not.toBe(draft);
    });
  });

  describe("formatPrescriptionSummary", () => {
    it("formats reps with rest", () => {
      expect(formatPrescriptionSummary(DEFAULT_EXERCISE_PRESCRIPTION)).toBe(
        "3×10 · 60s rest",
      );
    });

    it("formats flat duration and keeps kind visible", () => {
      const rx = {
        ...DEFAULT_EXERCISE_PRESCRIPTION,
        sets: 2,
        target: { kind: "duration", value: 45, unit: "s", nested: null },
        rest: null,
      };
      expect(formatPrescriptionSummary(rx)).toBe("2×45s");
    });

    it("formats sets-only prescriptions", () => {
      const rx = {
        ...DEFAULT_EXERCISE_PRESCRIPTION,
        target: { kind: null, value: null, unit: null, nested: null },
        rest: null,
      };
      expect(formatPrescriptionSummary(rx)).toBe("3 sets");
    });

    it("falls back to raw text for non-editable prescriptions", () => {
      const rx = {
        ...DEFAULT_EXERCISE_PRESCRIPTION,
        raw: "3x(10+10+10) rest-pause",
        target: {
          kind: "reps",
          value: null,
          unit: null,
          nested: [{ kind: "reps", value: 10 }],
        },
      };
      expect(formatPrescriptionSummary(rx)).toBe("3x(10+10+10) rest-pause");
    });

    it("labels non-editable prescriptions without raw text", () => {
      const rx = {
        ...DEFAULT_EXERCISE_PRESCRIPTION,
        raw: null,
        target: { kind: "tempo", value: null, unit: null, nested: null },
      };
      expect(formatPrescriptionSummary(rx)).toBe("Complex prescription");
    });

    it("returns null for missing prescriptions", () => {
      expect(formatPrescriptionSummary(null)).toBeNull();
      expect(formatPrescriptionSummary(undefined)).toBeNull();
    });
  });

  describe("itemPrescriptionSummary", () => {
    it("hides a summary that only restates the movement name", () => {
      expect(itemPrescriptionSummary({
        movement_name: "Sit-Up",
        prescription: { raw: "Sit-Up", parse_status: "raw" },
      })).toBeNull();
      expect(itemPrescriptionSummary({
        movement_name: "Sit-Up",
        prescription: { raw: "sit up*", parse_status: "raw" },
      })).toBeNull();
    });

    it("keeps legitimate dose, duration, and coaching summaries", () => {
      expect(itemPrescriptionSummary({
        movement_name: "Back Squat",
        prescription: DEFAULT_EXERCISE_PRESCRIPTION,
      })).toBe("3×10 · 60s rest");
      expect(itemPrescriptionSummary({
        movement_name: "Wall Sit",
        prescription: {
          ...DEFAULT_EXERCISE_PRESCRIPTION,
          sets: 2,
          target: { kind: "duration", value: 45, unit: "s", nested: null },
          rest: null,
        },
      })).toBe("2×45s");
      expect(itemPrescriptionSummary({
        movement_name: "Push-Up",
        prescription: {
          ...DEFAULT_EXERCISE_PRESCRIPTION,
          raw: "3x(10+10+10) rest-pause",
          target: { kind: "reps", value: null, unit: null, nested: { count: 3 } },
        },
      })).toBe("3x(10+10+10) rest-pause");
    });
  });

  describe("extractItemToDay", () => {
    it("extracts a middle item into a new single and demotes leftover linked_set", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      draft = addComponentToDay(draft, 2, componentFromExercise(exercise));
      const sourceId = draft.days[0].component_instances[0].instance_id;
      const originalRx = structuredClone(
        draft.days[0].component_instances[0].items[1].prescription,
      );
      draft = extractItemToDay(draft, sourceId, 1, 2, 0);
      const source = draft.days[0].component_instances[0];
      expect(source.items).toHaveLength(1);
      expect(source.component_type).toBe("single");
      expect(source.items[0].movement_id).toBe(42);
      const created = draft.days[1].component_instances[0];
      expect(created.component_type).toBe("single");
      expect(created.name).toBe("Reverse Lunge");
      expect(created.description).toBeNull();
      expect(created.origin).toEqual({
        kind: "exercise",
        movement_block_id: null,
        program_id: null,
        program_workout_id: null,
      });
      expect(created.items).toHaveLength(1);
      expect(created.items[0].movement_id).toBe(43);
      expect(created.items[0].prescription).toEqual(originalRx);
      expect(created.group_id).toBeNull();
      expect(created.group_label).toBeNull();
    });

    it("deletes the source component when its last item is extracted", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const sourceId = draft.days[0].component_instances[0].instance_id;
      draft = extractItemToDay(draft, sourceId, 0, 3, null);
      expect(draft.days[0].component_instances).toHaveLength(0);
      expect(draft.days[2].component_instances).toHaveLength(1);
      expect(draft.days[2].component_instances[0].instance_id).not.toBe(sourceId);
      expect(draft.days[2].component_instances[0].items[0].movement_id).toBe(42);
    });

    it("adopts workout-group membership when extracted into a group interior", () => {
      let draft = addComponentsToDay(createBlankDraft("Week"), 1, componentFromWorkout(workout));
      draft = addComponentToDay(draft, 1, componentFromBlock(block));
      const groupId = draft.days[0].component_instances[0].group_id;
      const sourceId = draft.days[0].component_instances[2].instance_id;
      draft = extractItemToDay(draft, sourceId, 0, 1, 1);
      const instances = draft.days[0].component_instances;
      const created = instances[1];
      expect(created.name).toBe("Back Squat");
      expect(created.group_id).toBe(groupId);
      expect(created.group_label).toBe("Lower Power");
      expect(groupDayInstances(instances)[0].type).toBe("group");
    });

    it("same-day extract uses pre-removal insertAt for final visual order", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      draft = addComponentToDay(
        draft,
        1,
        componentFromExercise({ movement_id: 7, name: "Other" }),
      );
      const [blockId, otherId] = draft.days[0].component_instances.map((i) => i.instance_id);
      // Extract Reverse Lunge to the end (insertAt=2 against [block, other]).
      draft = extractItemToDay(draft, blockId, 1, 1, 2);
      expect(draft.days[0].component_instances.map((i) => i.name)).toEqual([
        "Squat + Lunge",
        "Other",
        "Reverse Lunge",
      ]);
      expect(draft.days[0].component_instances[0].component_type).toBe("single");

      // Extract the leftover Back Squat (now the only item) to insertAt=1
      // against [demoted block, other, extracted lunge] → source is deleted.
      const leftoverId = draft.days[0].component_instances[0].instance_id;
      draft = extractItemToDay(draft, leftoverId, 0, 1, 1);
      expect(draft.days[0].component_instances.map((i) => i.name)).toEqual([
        "Back Squat",
        "Other",
        "Reverse Lunge",
      ]);
      expect(draft.days[0].component_instances.map((i) => i.instance_id)).toEqual([
        draft.days[0].component_instances[0].instance_id,
        otherId,
        draft.days[0].component_instances[2].instance_id,
      ]);
      expect(
        draft.days[0].component_instances.every((i) => i.instance_id !== leftoverId),
      ).toBe(true);

      // Last remaining item of the first pill, insertAt past the end after
      // deletion: [A, B] extract A at 2 → [B, A].
      let endDraft = addComponentToDay(
        createBlankDraft("Week"),
        1,
        componentFromExercise({ movement_id: 1, name: "Alpha" }),
      );
      endDraft = addComponentToDay(
        endDraft,
        1,
        componentFromExercise({ movement_id: 2, name: "Beta" }),
      );
      const alphaId = endDraft.days[0].component_instances[0].instance_id;
      endDraft = extractItemToDay(endDraft, alphaId, 0, 1, 2);
      expect(endDraft.days[0].component_instances.map((i) => i.name)).toEqual([
        "Beta",
        "Alpha",
      ]);
    });

    it("keeps circuit type when one item remains and throws on bad ids", () => {
      const circuit = {
        ...block,
        component_type: "circuit",
        component_name: "Mix",
      };
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(circuit));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = extractItemToDay(draft, id, 0, 2, 0);
      expect(draft.days[0].component_instances[0].component_type).toBe("circuit");
      expect(draft.days[0].component_instances[0].items).toHaveLength(1);
      expect(() => extractItemToDay(draft, "missing", 0, 1, 0)).toThrow(/not found/);
      expect(() => extractItemToDay(draft, id, 5, 1, 0)).toThrow(/out of range/);
    });
  });

  describe("moveItemToComponent", () => {
    it("moves an item between blocks, promoting a single target and demoting the source", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      draft = addComponentToDay(
        draft,
        1,
        componentFromExercise({ movement_id: 99, name: "Hang Clean" }),
      );
      const [blockId, singleId] = draft.days[0].component_instances.map((i) => i.instance_id);
      const movedRx = structuredClone(draft.days[0].component_instances[0].items[0].prescription);
      draft = moveItemToComponent(draft, blockId, 0, singleId, 0);
      const [source, target] = draft.days[0].component_instances;
      expect(source.instance_id).toBe(blockId);
      expect(source.component_type).toBe("single");
      expect(source.items.map((i) => i.movement_id)).toEqual([43]);
      expect(target.instance_id).toBe(singleId);
      expect(target.component_type).toBe("linked_set");
      expect(target.items.map((i) => i.movement_id)).toEqual([42, 99]);
      expect(target.items.map((i) => i.order_index)).toEqual([0, 1]);
      expect(target.items[0].prescription).toEqual(movedRx);
    });

    it("deletes a source that has no items left after the move", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      draft = addComponentToDay(
        draft,
        1,
        componentFromExercise({ movement_id: 99, name: "Hang Clean" }),
      );
      const [blockId, singleId] = draft.days[0].component_instances.map((i) => i.instance_id);
      draft = moveItemToComponent(draft, singleId, 0, blockId, null);
      expect(draft.days[0].component_instances).toHaveLength(1);
      expect(draft.days[0].component_instances[0].instance_id).toBe(blockId);
      expect(draft.days[0].component_instances[0].items.map((i) => i.movement_id)).toEqual([
        42, 43, 99,
      ]);
    });

    it("reorders items within the same component", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = moveItemToComponent(draft, id, 0, id, 2);
      expect(draft.days[0].component_instances[0].items.map((i) => i.movement_id)).toEqual([
        43, 42,
      ]);
      expect(draft.days[0].component_instances[0].items.map((i) => i.order_index)).toEqual([
        0, 1,
      ]);
      expect(draft.days[0].component_instances[0].component_type).toBe("linked_set");
    });

    it("moving an item downward past one neighbor lands in the dropped gap", () => {
      // [A, B, C]: dropping A into the gap between B and C (pre-removal
      // index 2) must yield [B, A, C], not [B, C, A].
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = addExerciseToComponent(draft, id, { movement_id: 99, name: "Plank" }, null);
      draft = moveItemToComponent(draft, id, 0, id, 2);
      expect(draft.days[0].component_instances[0].items.map((i) => i.movement_id)).toEqual([
        43, 42, 99,
      ]);
    });
  });

  describe("addExerciseToComponent", () => {
    it("appends a default-prescription item and promotes a single to linked_set", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromExercise(exercise));
      const id = draft.days[0].component_instances[0].instance_id;
      draft = addExerciseToComponent(
        draft,
        id,
        { movement_id: 88, name: "Box Jump" },
        null,
      );
      const inst = draft.days[0].component_instances[0];
      expect(inst.component_type).toBe("linked_set");
      expect(inst.items).toHaveLength(2);
      expect(inst.items[1]).toMatchObject({
        movement_id: 88,
        movement_name: "Box Jump",
        order_index: 1,
      });
      expect(inst.items[1].prescription).toEqual(DEFAULT_EXERCISE_PRESCRIPTION);
      expect(inst.items[0].prescription).toEqual(DEFAULT_EXERCISE_PRESCRIPTION);
    });
  });

  describe("absorbComponentIntoComponent", () => {
    it("absorbs a single into a block and deletes the source", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      draft = addComponentToDay(
        draft,
        2,
        componentFromExercise({ movement_id: 99, name: "Hang Clean" }),
      );
      const targetId = draft.days[0].component_instances[0].instance_id;
      const sourceId = draft.days[1].component_instances[0].instance_id;
      draft = absorbComponentIntoComponent(draft, sourceId, targetId, 1);
      expect(draft.days[1].component_instances).toHaveLength(0);
      const target = draft.days[0].component_instances[0];
      expect(target.items.map((i) => i.movement_id)).toEqual([42, 99, 43]);
      expect(target.component_type).toBe("linked_set");
    });

    it("promotes a single target to linked_set", () => {
      let draft = addComponentToDay(
        createBlankDraft("Week"),
        1,
        componentFromExercise({ movement_id: 1, name: "A" }),
      );
      draft = addComponentToDay(
        draft,
        1,
        componentFromExercise({ movement_id: 2, name: "B" }),
      );
      const [aId, bId] = draft.days[0].component_instances.map((i) => i.instance_id);
      draft = absorbComponentIntoComponent(draft, bId, aId, null);
      expect(draft.days[0].component_instances).toHaveLength(1);
      expect(draft.days[0].component_instances[0].component_type).toBe("linked_set");
      expect(draft.days[0].component_instances[0].items.map((i) => i.movement_id)).toEqual([
        1, 2,
      ]);
    });

    it("rejects multi-item sources and self-absorb", () => {
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(block));
      draft = addComponentToDay(draft, 1, componentFromExercise(exercise));
      const [blockId, singleId] = draft.days[0].component_instances.map((i) => i.instance_id);
      expect(() => absorbComponentIntoComponent(draft, blockId, singleId, null)).toThrow(
        /only single-exercise components can be absorbed/,
      );
      expect(() => absorbComponentIntoComponent(draft, singleId, singleId, null)).toThrow(
        /into itself/,
      );
    });
  });

  describe("nested prescription survival", () => {
    const nestedRx = {
      raw: "3x(10+10+10) rest-pause",
      parse_status: "raw",
      sets: 3,
      target: {
        kind: "reps",
        value: null,
        unit: null,
        nested: [{ kind: "reps", value: 10 }],
      },
      side: null,
      load: null,
      tempo: null,
      rest: { scope: "between_sets", seconds: 60 },
      cues: null,
      equipment_setup: null,
      unparsed_segments: [],
    };

    it("extractItemToDay and moveItemToComponent preserve nested prescriptions byte-for-byte", () => {
      const nestedBlock = {
        ...block,
        items: [
          {
            movement_id: 42,
            movement_name: "Back Squat",
            order_index: 0,
            prescription: nestedRx,
          },
          {
            movement_id: 43,
            movement_name: "Reverse Lunge",
            order_index: 1,
            prescription: DEFAULT_EXERCISE_PRESCRIPTION,
          },
        ],
      };
      let draft = addComponentToDay(createBlankDraft("Week"), 1, componentFromBlock(nestedBlock));
      draft = addComponentToDay(
        draft,
        1,
        componentFromExercise({ movement_id: 99, name: "Hang Clean" }),
      );
      const [blockId, singleId] = draft.days[0].component_instances.map((i) => i.instance_id);
      expect(
        isEditablePrescription(draft.days[0].component_instances[0].items[0].prescription),
      ).toBe(false);

      const extracted = extractItemToDay(draft, blockId, 0, 2, 0);
      expect(extracted.days[1].component_instances[0].items[0].prescription).toEqual(nestedRx);

      const moved = moveItemToComponent(draft, blockId, 0, singleId, 0);
      expect(moved.days[0].component_instances[1].items[0].prescription).toEqual(nestedRx);
      expect(moved.days[0].component_instances[1].items[0].prescription).not.toBe(
        draft.days[0].component_instances[0].items[0].prescription,
      );
    });
  });

  describe("multi-week drafts", () => {
    it("weekNumberOfDay and dayInWeek map global day numbers", () => {
      expect(weekNumberOfDay(1)).toBe(1);
      expect(weekNumberOfDay(7)).toBe(1);
      expect(weekNumberOfDay(8)).toBe(2);
      expect(dayInWeek(1)).toBe(1);
      expect(dayInWeek(7)).toBe(7);
      expect(dayInWeek(8)).toBe(1);
      expect(dayInWeek(14)).toBe(7);
    });

    it("addWeek grows to 14 days with contiguous numbering and caps at 12 weeks", () => {
      let draft = createBlankDraft("Test");
      expect(weekCount(draft)).toBe(1);
      draft = addWeek(draft);
      expect(draft.days).toHaveLength(14);
      expect(draft.days.map((d) => d.day_number)).toEqual(
        Array.from({ length: 14 }, (_, i) => i + 1),
      );
      expect(weekCount(draft)).toBe(2);
      expect(summarizeDraft(draft)).toMatchObject({ dayCount: 14, weekCount: 2 });
      expect(serializeDraft(draft).days).toHaveLength(14);

      for (let i = 0; i < 10; i += 1) draft = addWeek(draft);
      expect(weekCount(draft)).toBe(12);
      expect(draft.days).toHaveLength(84);
      expect(() => addWeek(draft)).toThrow("programs are capped at 12 weeks");
    });

    it("duplicateWeek copies content with fresh ids, remapped groups, and inserts after the source week", () => {
      let draft = createBlankDraft("Test");
      draft = addComponentsToDay(draft, 1, componentFromWorkout(workout));
      draft = setDayWorkoutTitle(draft, 1, "Lower Power");
      draft = addWeek(draft);
      const original = draft.days[0].component_instances;
      const originalIds = original.map((inst) => inst.instance_id);
      const originalGroupId = original[0].group_id;
      expect(original[0].group_id).toBe(original[1].group_id);

      draft = duplicateWeek(draft, 1);
      expect(weekCount(draft)).toBe(3);
      expect(draft.days).toHaveLength(21);
      expect(draft.days.map((d) => d.day_number)).toEqual(
        Array.from({ length: 21 }, (_, i) => i + 1),
      );
      expect(draft.days[0].component_instances.map((inst) => inst.instance_id)).toEqual(
        originalIds,
      );
      expect(draft.days[0].workout_title).toBe("Lower Power");

      const copied = draft.days[7].component_instances;
      expect(draft.days[7].day_number).toBe(8);
      expect(copied).toHaveLength(2);
      expect(copied.map((inst) => inst.instance_id)).not.toEqual(originalIds);
      expect(copied.every((inst) => !originalIds.includes(inst.instance_id))).toBe(true);
      expect(copied[0].group_id).toBe(copied[1].group_id);
      expect(copied[0].group_id).not.toBe(originalGroupId);
      expect(copied[0].group_label).toBe("Lower Power");
      expect(copied[1].group_label).toBe("Lower Power");
      expect(draft.days[7].workout_title).toBe("Lower Power");
      expect(draft.days[14].component_instances).toHaveLength(0);

      let capped = createBlankDraft("Test");
      for (let i = 0; i < 11; i += 1) capped = addWeek(capped);
      expect(weekCount(capped)).toBe(12);
      expect(() => duplicateWeek(capped, 1)).toThrow("programs are capped at 12 weeks");
    });

    it("removeWeek renumbers a middle week so day 15 becomes day 8 and refuses the last week", () => {
      let draft = createBlankDraft("Test");
      draft = addWeek(draft);
      draft = addWeek(draft);
      draft = addComponentToDay(draft, 15, componentFromExercise(exercise));
      expect(draft.days[14].day_number).toBe(15);

      draft = removeWeek(draft, 2);
      expect(weekCount(draft)).toBe(2);
      expect(draft.days).toHaveLength(14);
      expect(draft.days.map((d) => d.day_number)).toEqual(
        Array.from({ length: 14 }, (_, i) => i + 1),
      );
      expect(draft.days[7].day_number).toBe(8);
      expect(draft.days[7].component_instances).toHaveLength(1);
      expect(draft.days[7].component_instances[0].name).toBe("Back Squat");

      expect(() => removeWeek(createBlankDraft("Test"), 1)).toThrow(
        "a program needs at least one week",
      );
    });

    it("validateDraft accepts 14-day drafts and rejects 10 and 91", () => {
      expect(validateDraft(addWeek(createBlankDraft("Test"))).ok).toBe(true);

      const ten = {
        format_version: 2,
        name: "Ten",
        days: Array.from({ length: 10 }, (_, i) => ({
          day_number: i + 1,
          workout_title: null,
          component_instances: [],
        })),
      };
      const tenResult = validateDraft(ten);
      expect(tenResult.ok).toBe(false);
      expect(tenResult.errors.some((e) => /multiple of 7/.test(e))).toBe(true);

      const ninetyOne = {
        format_version: 2,
        name: "Too long",
        days: Array.from({ length: 91 }, (_, i) => ({
          day_number: i + 1,
          workout_title: null,
          component_instances: [],
        })),
      };
      expect(validateDraft(ninetyOne).ok).toBe(false);
    });

    it("moveComponent still works across weeks (day 3 → day 10)", () => {
      let draft = addWeek(createBlankDraft("Test"));
      draft = addComponentToDay(draft, 3, componentFromExercise(exercise));
      const id = draft.days[2].component_instances[0].instance_id;
      draft = moveComponent(draft, id, 10);
      expect(draft.days[2].component_instances).toHaveLength(0);
      expect(draft.days[9].day_number).toBe(10);
      expect(draft.days[9].component_instances[0].instance_id).toBe(id);
    });
  });
});
