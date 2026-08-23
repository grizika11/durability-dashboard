function importIssue(code, severity, sourceType, sourceId, message) {
  return {
    code,
    severity,
    source_type: sourceType,
    source_id: sourceId == null ? null : String(sourceId),
    message,
  };
}

function sourceId(value) {
  return value == null ? null : String(value);
}

function canonicalWorkouts(canonical) {
  return (canonical?.program?.days || []).flatMap((day) => day.workouts || []);
}

function canonicalComponents(canonical) {
  return canonicalWorkouts(canonical).flatMap((workout) => workout.components || []);
}

function canonicalPrescriptions(canonical) {
  return canonicalComponents(canonical)
    .flatMap((component) => component.exercise_prescriptions || []);
}

function duplicateIds(ids) {
  const counts = new Map();
  ids.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([id]) => id);
}

export function validateCanonicalProgram(source, canonical) {
  const issues = [];
  const sourceWorkouts = Array.isArray(source?.workouts) ? source.workouts : [];
  const sourceItems = Array.isArray(source?.workout_items) ? source.workout_items : [];
  const outputWorkouts = canonicalWorkouts(canonical);
  const outputComponents = canonicalComponents(canonical);
  const outputPrescriptions = canonicalPrescriptions(canonical);

  const sourceWorkoutIds = sourceWorkouts.map((workout) => sourceId(workout?.id));
  const canonicalWorkoutIds = outputWorkouts.map((workout) => sourceId(workout?.source_id));

  duplicateIds(canonicalWorkoutIds).forEach((id) => {
    issues.push(importIssue(
      "DUPLICATE_CANONICAL_WORKOUT",
      "error",
      "workout",
      id,
      `Source Workout ${id} appears more than once in canonical output.`,
    ));
  });

  sourceWorkoutIds.forEach((id) => {
    const count = canonicalWorkoutIds.filter((candidate) => candidate === id).length;
    if (count === 0) {
      issues.push(importIssue(
        "MISSING_CANONICAL_WORKOUT",
        "error",
        "workout",
        id,
        `Source Workout ${id} is missing from canonical output.`,
      ));
    }
  });

  const sourceItemIds = sourceItems.map((item) => sourceId(item?.id));
  const accountedItemIds = outputComponents.flatMap((component) =>
    (component.source_item_ids || []).map(sourceId));

  duplicateIds(accountedItemIds).forEach((id) => {
    issues.push(importIssue(
      "DUPLICATE_SOURCE_ITEM_ACCOUNTING",
      "error",
      "workout_item",
      id,
      `Source WorkoutItem ${id} is assigned to more than one WorkoutComponent.`,
    ));
  });

  sourceItemIds.forEach((id) => {
    const count = accountedItemIds.filter((candidate) => candidate === id).length;
    if (count === 0) {
      issues.push(importIssue(
        "UNACCOUNTED_SOURCE_ITEM",
        "error",
        "workout_item",
        id,
        `Source WorkoutItem ${id} is not assigned to a WorkoutComponent.`,
      ));
    }
  });

  const sourceItemsById = new Map(
    sourceItems.map((item) => [sourceId(item?.id), item]),
  );

  outputComponents.forEach((component) => {
    if (component.type === "circuit") {
      const circuitId = sourceId(component.source_item_ids?.[0]);
      const sourceItem = sourceItemsById.get(circuitId);
      if (sourceItem && component.raw_instructions !== (sourceItem.info ?? "")) {
        issues.push(importIssue(
          "CIRCUIT_RAW_TEXT_MISMATCH",
          "error",
          "workout_item",
          circuitId,
          "Circuit raw instructions do not exactly match the source WorkoutItem info.",
        ));
      }
      if (sourceItem && (component.source_name ?? "") !== (sourceItem.name ?? "")) {
        issues.push(importIssue(
          "CIRCUIT_SOURCE_NAME_MISMATCH",
          "error",
          "workout_item",
          circuitId,
          "Circuit source_name does not match the source WorkoutItem name.",
        ));
      }
      return;
    }

    (component.exercise_prescriptions || []).forEach((prescription) => {
      const itemId = sourceId(prescription?.source_item_id);
      const sourceItem = sourceItemsById.get(itemId);
      if (!sourceItem) return;
      if (prescription?.prescription?.raw !== (sourceItem.info ?? "")) {
        issues.push(importIssue(
          "PRESCRIPTION_RAW_TEXT_MISMATCH",
          "error",
          "workout_item",
          itemId,
          "Canonical prescription raw text does not exactly match the source WorkoutItem info.",
        ));
      }
    });
  });

  return {
    valid: !issues.some((entry) => entry.severity === "error"),
    issues,
    counts: {
      source_workouts: sourceWorkouts.length,
      canonical_workouts: outputWorkouts.length,
      source_items: sourceItems.length,
      accounted_source_items: accountedItemIds.length,
      canonical_prescriptions: outputPrescriptions.length,
    },
  };
}
