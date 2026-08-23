import { buildWorkoutComponents } from "./buildWorkoutComponents";
import { normalizeTrueCoachTimeline } from "./normalizeTrueCoachTimeline";
import { parseCircuitChildren } from "./parseCircuitChildren";
import { parsePrescription } from "./parsePrescription";
import { validateCanonicalProgram } from "./validateCanonicalProgram";

function sourceId(value) {
  return value == null ? null : String(value);
}

function itemsForWorkout(sourceItems, workoutId) {
  return sourceItems.filter((item) =>
    sourceId(item?.workout_id) === sourceId(workoutId));
}

function prescriptionFromSourceItem(item) {
  return {
    source_item_id: sourceId(item?.id),
    source_line_number: null,
    source_exercise_id: sourceId(item?.exercise_id),
    source_name: item?.name ?? "",
    position: item?.position == null ? null : Number(item.position),
    prescription: parsePrescription(item?.info ?? ""),
  };
}

function canonicalComponent(structuralComponent) {
  const sourceItems = structuralComponent.source_items || [];

  if (structuralComponent.type === "circuit") {
    const circuitItem = sourceItems[0] || {};
    const rawInstructions = circuitItem.info ?? "";
    const parsed = parseCircuitChildren(
      rawInstructions,
      circuitItem.selected_exercises,
    );
    return {
      component: {
        type: "circuit",
        position: structuralComponent.position,
        source_item_ids: structuralComponent.source_item_ids,
        source_name: circuitItem.name ?? "",
        raw_instructions: rawInstructions,
        exercise_prescriptions: parsed.children.map((child, index) => ({
          source_item_id: sourceId(circuitItem.id),
          source_line_number: child.source_line_number,
          source_exercise_id: sourceId(child.source_exercise_id),
          source_name: child.source_name,
          position: index + 1,
          prescription: child.prescription,
        })),
      },
      issues: parsed.issues,
    };
  }

  return {
    component: {
      type: structuralComponent.type,
      position: structuralComponent.position,
      source_item_ids: structuralComponent.source_item_ids,
      raw_instructions: null,
      exercise_prescriptions: sourceItems.map(prescriptionFromSourceItem),
    },
    issues: [],
  };
}

export function translateTrueCoachProgram(source) {
  const program = source?.program || {};
  const workouts = Array.isArray(source?.workouts) ? source.workouts : [];
  const workoutItems = Array.isArray(source?.workout_items) ? source.workout_items : [];
  const timeline = normalizeTrueCoachTimeline(workouts, program.highest_position);
  const transformIssues = [...timeline.issues];

  const days = timeline.days.map((day) => ({
    day_number: day.day_number,
    day_type: day.day_type,
    workouts: day.workouts.map((workout) => {
      const sourceWorkout = workout.source_workout || {};
      const grouped = buildWorkoutComponents(
        itemsForWorkout(workoutItems, sourceWorkout.id),
      );
      transformIssues.push(...grouped.issues);

      const components = grouped.components.map((structuralComponent) => {
        const canonical = canonicalComponent(structuralComponent);
        transformIssues.push(...canonical.issues);
        return canonical.component;
      });

      const { source_workout: _sourceWorkout, ...canonicalWorkout } = workout;
      return {
        ...canonicalWorkout,
        components,
      };
    }),
  }));

  const canonical = {
    format_version: 1,
    source: {
      system: "truecoach",
      program_id: sourceId(program.id),
      program_name: program.name ?? "",
    },
    program: {
      source_id: sourceId(program.id),
      name: program.name ?? "",
      description: program.description ?? null,
      duration_days: Number(program.highest_position) || 0,
      days,
    },
    issues: transformIssues,
    manifest: {
      source_workout_count: workouts.length,
      source_item_count: workoutItems.length,
      canonical_workout_count: days.flatMap((day) => day.workouts).length,
      canonical_prescription_count: days
        .flatMap((day) => day.workouts)
        .flatMap((workout) => workout.components)
        .flatMap((component) => component.exercise_prescriptions).length,
    },
  };

  const validation = validateCanonicalProgram(source, canonical);
  canonical.issues = [...canonical.issues, ...validation.issues];
  canonical.manifest = {
    source_workout_count: validation.counts.source_workouts,
    source_item_count: validation.counts.source_items,
    canonical_workout_count: validation.counts.canonical_workouts,
    canonical_prescription_count: validation.counts.canonical_prescriptions,
  };

  return canonical;
}
