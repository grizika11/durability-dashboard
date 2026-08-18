function numericPosition(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function sourceId(workout, index) {
  return workout?.id == null ? `missing-workout-id-${index + 1}` : String(workout.id);
}

function issue(code, severity, sourceIdValue, message) {
  return {
    code,
    severity,
    source_type: "workout",
    source_id: sourceIdValue,
    message,
  };
}

function normalizeSelectedExercises(selectedExercises) {
  if (!Array.isArray(selectedExercises)) return [];

  return selectedExercises.map((exercise) => ({
    source_id: exercise?.id == null ? null : String(exercise.id),
    name: exercise?.name ?? null,
  }));
}

function normalizeWorkout(workout, id, order) {
  return {
    source_id: id,
    title: workout?.title ?? "",
    order_within_day: order,
    rest_day: workout?.rest_day === true,
    rest_day_instructions: workout?.rest_day_instructions ?? "",
    warmup: workout?.warmup ?? null,
    warmup_selected_exercises: normalizeSelectedExercises(workout?.warmup_selected_exercises),
    cooldown: workout?.cooldown ?? null,
    cooldown_selected_exercises: normalizeSelectedExercises(workout?.cooldown_selected_exercises),
    hidden: workout?.hidden === true,
    source_workout: workout,
  };
}

/**
 * Reconstructs TrueCoach's sparse, relative workout timeline as explicit
 * ProgramDay containers. The retained highest position preserves blank days.
 */
export function normalizeTrueCoachTimeline(workouts, highestPosition) {
  const issues = [];
  const sourceWorkouts = Array.isArray(workouts) ? workouts : [];

  if (!Array.isArray(workouts)) {
    issues.push(issue(
      "INVALID_WORKOUTS",
      "error",
      null,
      "Workouts must be an array.",
    ));
  }

  const normalizedHighestPosition = numericPosition(highestPosition);
  if (normalizedHighestPosition == null || normalizedHighestPosition < 0 || !Number.isInteger(normalizedHighestPosition)) {
    issues.push(issue(
      "INVALID_HIGHEST_POSITION",
      "error",
      null,
      "Program highest_position must be a non-negative integer.",
    ));
  }

  const entries = sourceWorkouts.map((workout, index) => {
    const id = sourceId(workout, index);
    const position = numericPosition(workout?.position);
    const order = numericPosition(workout?.order);

    if (position == null || !Number.isInteger(position) || position < 1) {
      issues.push(issue(
        "MISSING_WORKOUT_POSITION",
        "error",
        id,
        "Workout is missing a positive integer position.",
      ));
    }
    if (order == null || !Number.isInteger(order) || order < 1) {
      issues.push(issue(
        "MISSING_WORKOUT_ORDER",
        "warning",
        id,
        "Workout is missing a positive integer order.",
      ));
    }
    if (normalizedHighestPosition != null && position != null && position > normalizedHighestPosition) {
      issues.push(issue(
        "WORKOUT_POSITION_EXCEEDS_TIMELINE",
        "error",
        id,
        `Workout position ${position} exceeds highest_position ${normalizedHighestPosition}.`,
      ));
    }

    return { workout, id, position, order, index };
  });

  const usableHighestPosition = normalizedHighestPosition != null && normalizedHighestPosition >= 0
    ? normalizedHighestPosition
    : 0;
  const days = Array.from({ length: usableHighestPosition }, (_, index) => ({
    day_number: index + 1,
    day_type: "unscheduled",
    workouts: [],
  }));

  entries
    .filter((entry) => entry.position != null && Number.isInteger(entry.position) && entry.position >= 1 && entry.position <= usableHighestPosition)
    .sort((left, right) => {
      if (left.position !== right.position) return left.position - right.position;
      const leftOrder = left.order == null ? Number.POSITIVE_INFINITY : left.order;
      const rightOrder = right.order == null ? Number.POSITIVE_INFINITY : right.order;
      if (leftOrder !== rightOrder) return leftOrder - rightOrder;
      return left.id.localeCompare(right.id);
    })
    .forEach((entry) => {
      days[entry.position - 1].workouts.push(normalizeWorkout(entry.workout, entry.id, entry.order));
    });

  days.forEach((day) => {
    if (day.workouts.length === 0) return;
    const allRestDays = day.workouts.every((workout) => workout.rest_day);
    day.day_type = allRestDays ? "rest" : "training";
  });

  return { days, issues };
}
