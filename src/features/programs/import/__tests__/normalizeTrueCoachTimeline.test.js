import { describe, expect, it } from "vitest";
import { normalizeTrueCoachTimeline } from "../normalizeTrueCoachTimeline";

function workout(id, position, order, overrides = {}) {
  return {
    id,
    position,
    order,
    title: `Workout ${id}`,
    rest_day: false,
    rest_day_instructions: "",
    warmup: null,
    cooldown: null,
    hidden: false,
    ...overrides,
  };
}

describe("normalizeTrueCoachTimeline", () => {
  it("creates explicit unscheduled days and sorts workouts without using source array order", () => {
    const result = normalizeTrueCoachTimeline([
      workout("workout-3", 3, 1),
      workout("workout-1", 1, 1),
    ], 3);

    expect(result.days.map((day) => ({
      day_number: day.day_number,
      day_type: day.day_type,
      workout_ids: day.workouts.map((entry) => entry.source_id),
    }))).toEqual([
      { day_number: 1, day_type: "training", workout_ids: ["workout-1"] },
      { day_number: 2, day_type: "unscheduled", workout_ids: [] },
      { day_number: 3, day_type: "training", workout_ids: ["workout-3"] },
    ]);
    expect(result.issues).toEqual([]);
  });

  it("orders two same-day workouts by order then source ID even when order values are non-contiguous", () => {
    const result = normalizeTrueCoachTimeline([
      workout("workout-z", 2, 9),
      workout("workout-b", 2, 4),
      workout("workout-a", 2, 4),
    ], 2);

    expect(result.days[1].workouts.map((entry) => entry.source_id)).toEqual([
      "workout-a",
      "workout-b",
      "workout-z",
    ]);
  });

  it("marks a day rest only when every occupying workout is explicitly a rest day", () => {
    const result = normalizeTrueCoachTimeline([
      workout("rest-workout", 1, 1, { rest_day: true, rest_day_instructions: "Walk" }),
      workout("training-workout", 2, 1),
    ], 2);

    expect(result.days[0]).toMatchObject({ day_type: "rest" });
    expect(result.days[1]).toMatchObject({ day_type: "training" });
  });

  it("normalizes embedded warmup and cooldown exercise references without resolving them", () => {
    const result = normalizeTrueCoachTimeline([
      workout("workout-1", 1, 1, {
        warmup_selected_exercises: [
          { id: 101, name: "Cat-Cow", video_url: "source-only.mp4" },
        ],
        cooldown_selected_exercises: [
          { id: "cooldown-1", name: "Crocodile Breathing" },
        ],
      }),
    ], 1);

    expect(result.days[0].workouts[0]).toMatchObject({
      warmup_selected_exercises: [
        { source_id: "101", name: "Cat-Cow" },
      ],
      cooldown_selected_exercises: [
        { source_id: "cooldown-1", name: "Crocodile Breathing" },
      ],
    });
  });

  it("uses empty selected-exercise arrays when the source fields are absent or invalid", () => {
    const result = normalizeTrueCoachTimeline([
      workout("workout-1", 1, 1, {
        warmup_selected_exercises: null,
        cooldown_selected_exercises: "not-an-array",
      }),
    ], 1);

    expect(result.days[0].workouts[0]).toMatchObject({
      warmup_selected_exercises: [],
      cooldown_selected_exercises: [],
    });
  });

  it("reports a missing workout position without placing the workout on an invented day", () => {
    const result = normalizeTrueCoachTimeline([workout("missing", null, 1)], 2);

    expect(result.days.every((day) => day.workouts.length === 0)).toBe(true);
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: "MISSING_WORKOUT_POSITION",
      source_id: "missing",
      severity: "error",
    }));
  });

  it("reports a workout outside the retained timeline", () => {
    const result = normalizeTrueCoachTimeline([workout("too-far", 4, 1)], 3);

    expect(result.days).toHaveLength(3);
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: "WORKOUT_POSITION_EXCEEDS_TIMELINE",
      source_id: "too-far",
    }));
  });

  it("is deterministic and does not mutate source workouts", () => {
    const source = [
      workout("workout-b", 2, 2, {
        warmup_selected_exercises: [{ id: 1, name: "Warmup" }],
        cooldown_selected_exercises: [{ id: 2, name: "Cooldown" }],
      }),
      workout("workout-a", 2, 1),
    ];
    const before = structuredClone(source);

    expect(normalizeTrueCoachTimeline(source, 2)).toEqual(normalizeTrueCoachTimeline(source, 2));
    expect(source).toEqual(before);
  });
});
