function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function sourceId(value) {
  return value == null ? null : String(value);
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function comparableResource(value, type) {
  if (type !== "program" || !Array.isArray(value?.workout_ids)) return value;
  return {
    ...value,
    workout_ids: value.workout_ids.map(String).sort(),
  };
}

function addUnique(map, value, type, conflicts) {
  const id = sourceId(value?.id);
  if (!id) return;
  const previous = map.get(id);
  if (
    previous
    && stableJson(comparableResource(previous, type)) !== stableJson(comparableResource(value, type))
  ) {
    conflicts.push({ type, id });
  }
  map.set(id, value);
}

function decodeHarContent(content) {
  if (typeof content?.text !== "string") return null;
  if (content.encoding !== "base64") return content.text;
  if (typeof Buffer !== "undefined") {
    return Buffer.from(content.text, "base64").toString("utf8");
  }
  const binary = atob(content.text);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function responseJson(entry, parseErrors) {
  const text = decodeHarContent(entry?.response?.content);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    parseErrors.push({
      url: entry?.request?.url || null,
      message: error?.message || "Invalid JSON response body",
    });
    return null;
  }
}

function mergeIds(target, values) {
  asArray(values).forEach((value) => {
    const id = sourceId(value);
    if (id) target.add(id);
  });
}

function requestWorkoutIds(url) {
  try {
    return new URL(url).searchParams.getAll("ids[]").map(String);
  } catch {
    return [];
  }
}

function pathFor(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

function programIdFromPage(path) {
  return path.match(/^\/coach\/programs\/(\d+)\/workouts$/)?.[1] || null;
}

function arraysFromWorkoutEnvelope(payload) {
  if (!payload || typeof payload !== "object") {
    return { workouts: [], workoutItems: [], comments: [] };
  }
  const workouts = asArray(payload.workouts);
  if (payload.workout && typeof payload.workout === "object") {
    workouts.push(payload.workout);
  }
  return {
    workouts,
    workoutItems: asArray(payload.workout_items),
    comments: asArray(payload.comments),
  };
}

function buildCorpus(state) {
  const workoutProgramIds = new Map();
  state.workouts.forEach((workout, workoutId) => {
    const programId = sourceId(workout?.program_id);
    if (!programId) return;
    workoutProgramIds.set(workoutId, programId);
    if (!state.programWorkoutIds.has(programId)) {
      state.programWorkoutIds.set(programId, new Set());
    }
    state.programWorkoutIds.get(programId).add(workoutId);
  });

  state.programs.forEach((program, programId) => {
    if (!state.programWorkoutIds.has(programId)) {
      state.programWorkoutIds.set(programId, new Set());
    }
    mergeIds(state.programWorkoutIds.get(programId), program?.workout_ids);
  });

  const syntheticProgramIds = [];
  state.programWorkoutIds.forEach((workoutIds, programId) => {
    if (state.programs.has(programId)) return;
    const workouts = [...workoutIds]
      .map((id) => state.workouts.get(id))
      .filter(Boolean);
    const name = workouts.find((workout) => workout?.program_name)?.program_name;
    const highestPosition = Math.max(
      0,
      ...workouts.map((workout) => Number(workout?.position) || 0),
    );
    state.programs.set(programId, {
      id: Number.isFinite(Number(programId)) ? Number(programId) : programId,
      name: name || `TrueCoach Program ${programId}`,
      description: null,
      highest_position: highestPosition,
      workout_ids: [...workoutIds],
      _synthetic: true,
    });
    syntheticProgramIds.push(programId);
  });

  const timelineRepairs = [];
  const programs = [...state.programs.values()].map((program) => {
    const programId = sourceId(program?.id);
    const workoutIds = state.programWorkoutIds.get(programId) || new Set();
    const highestWorkoutPosition = Math.max(
      0,
      ...[...workoutIds]
        .map((id) => Number(state.workouts.get(id)?.position))
        .filter((position) => Number.isInteger(position) && position > 0),
    );
    const sourceHighestPosition = Number(program?.highest_position);
    const shouldExtendTimeline = highestWorkoutPosition > 0
      && (!Number.isInteger(sourceHighestPosition) || highestWorkoutPosition > sourceHighestPosition);
    if (shouldExtendTimeline) {
      timelineRepairs.push({
        program_id: programId,
        source_highest_position: program?.highest_position ?? null,
        repaired_highest_position: highestWorkoutPosition,
      });
    }
    return {
      ...program,
      ...(shouldExtendTimeline ? { highest_position: highestWorkoutPosition } : {}),
      workout_ids: [...workoutIds],
    };
  });

  return {
    format_version: 1,
    source: "truecoach",
    programs,
    workouts: [...state.workouts.values()],
    workout_items: [...state.workoutItems.values()],
    comments: [...state.comments.values()],
    exercises: [...state.exercises.values()],
    program_tags: [...state.programTags.values()],
    extraction: {
      response_body_count: state.responseBodyCount,
      bodyless_workout_response_count: state.bodylessWorkoutResponses,
      parse_errors: state.parseErrors,
      conflicts: state.conflicts,
      synthetic_program_ids: syntheticProgramIds,
      timeline_repairs: timelineRepairs,
    },
  };
}

export function extractTrueCoachCorpusFromHars(hars) {
  const state = {
    programs: new Map(),
    workouts: new Map(),
    workoutItems: new Map(),
    comments: new Map(),
    exercises: new Map(),
    programTags: new Map(),
    programWorkoutIds: new Map(),
    parseErrors: [],
    conflicts: [],
    responseBodyCount: 0,
    bodylessWorkoutResponses: 0,
  };

  asArray(hars).forEach((har) => {
    const entries = asArray(har?.log?.entries)
      .slice()
      .sort((a, b) => String(a?.startedDateTime).localeCompare(String(b?.startedDateTime)));
    let currentProgramId = null;

    entries.forEach((entry) => {
      const url = entry?.request?.url || "";
      const path = pathFor(url);
      const pageProgramId = programIdFromPage(path);
      if (pageProgramId) currentProgramId = pageProgramId;

      const isPrograms = path === "/proxy/api/programs";
      const isWorkouts = path === "/proxy/api/workouts" || /^\/proxy\/api\/workouts\/[^/]+$/.test(path);
      const isExercises = path === "/proxy/api/exercises";
      if (!isPrograms && !isWorkouts && !isExercises) return;

      const requestedIds = isWorkouts ? requestWorkoutIds(url) : [];
      if (currentProgramId && requestedIds.length) {
        if (!state.programWorkoutIds.has(currentProgramId)) {
          state.programWorkoutIds.set(currentProgramId, new Set());
        }
        mergeIds(state.programWorkoutIds.get(currentProgramId), requestedIds);
      }

      const payload = responseJson(entry, state.parseErrors);
      if (!payload) {
        if (isWorkouts) state.bodylessWorkoutResponses += 1;
        return;
      }
      state.responseBodyCount += 1;

      if (isPrograms) {
        asArray(payload.programs).forEach((program) => {
          addUnique(state.programs, program, "program", state.conflicts);
          const programId = sourceId(program?.id);
          if (!programId) return;
          if (!state.programWorkoutIds.has(programId)) {
            state.programWorkoutIds.set(programId, new Set());
          }
          mergeIds(state.programWorkoutIds.get(programId), program?.workout_ids);
        });
        asArray(payload.program_tags).forEach((tag) => {
          addUnique(state.programTags, tag, "program_tag", state.conflicts);
        });
      }

      if (isExercises) {
        asArray(payload.exercises).forEach((exercise) => {
          addUnique(state.exercises, exercise, "exercise", state.conflicts);
        });
      }

      if (isWorkouts) {
        const envelope = arraysFromWorkoutEnvelope(payload);
        envelope.workouts.forEach((workout) => {
          addUnique(state.workouts, workout, "workout", state.conflicts);
        });
        envelope.workoutItems.forEach((item) => {
          addUnique(state.workoutItems, item, "workout_item", state.conflicts);
        });
        envelope.comments.forEach((comment) => {
          addUnique(state.comments, comment, "comment", state.conflicts);
        });
      }
    });
  });

  return buildCorpus(state);
}

export function mergeTrueCoachCorpora(corpora) {
  const state = {
    programs: new Map(),
    workouts: new Map(),
    workoutItems: new Map(),
    comments: new Map(),
    exercises: new Map(),
    programTags: new Map(),
    programWorkoutIds: new Map(),
    parseErrors: [],
    conflicts: [],
    responseBodyCount: 0,
    bodylessWorkoutResponses: 0,
  };

  asArray(corpora).forEach((corpus) => {
    asArray(corpus?.programs).forEach((value) => {
      addUnique(state.programs, value, "program", state.conflicts);
      const id = sourceId(value?.id);
      if (!id) return;
      if (!state.programWorkoutIds.has(id)) state.programWorkoutIds.set(id, new Set());
      mergeIds(state.programWorkoutIds.get(id), value?.workout_ids);
    });
    asArray(corpus?.workouts).forEach((value) => addUnique(state.workouts, value, "workout", state.conflicts));
    asArray(corpus?.workout_items).forEach((value) => addUnique(state.workoutItems, value, "workout_item", state.conflicts));
    asArray(corpus?.comments).forEach((value) => addUnique(state.comments, value, "comment", state.conflicts));
    asArray(corpus?.exercises).forEach((value) => addUnique(state.exercises, value, "exercise", state.conflicts));
    asArray(corpus?.program_tags).forEach((value) => addUnique(state.programTags, value, "program_tag", state.conflicts));
    state.responseBodyCount += Number(corpus?.extraction?.response_body_count) || 0;
    state.bodylessWorkoutResponses += Number(corpus?.extraction?.bodyless_workout_response_count) || 0;
    state.parseErrors.push(...asArray(corpus?.extraction?.parse_errors));
    state.conflicts.push(...asArray(corpus?.extraction?.conflicts));
  });

  return buildCorpus(state);
}

export function validateTrueCoachCorpus(corpus) {
  const workouts = new Map(asArray(corpus?.workouts).map((value) => [sourceId(value?.id), value]));
  const items = asArray(corpus?.workout_items);
  const exercises = new Set(asArray(corpus?.exercises).map((value) => sourceId(value?.id)));
  const missingWorkoutIds = new Set();
  const incompletePrograms = [];

  asArray(corpus?.programs).forEach((program) => {
    const missing = asArray(program?.workout_ids)
      .map(sourceId)
      .filter((id) => id && !workouts.has(id));
    missing.forEach((id) => missingWorkoutIds.add(id));
    if (missing.length) {
      incompletePrograms.push({
        program_id: sourceId(program?.id),
        name: program?.name || null,
        missing_workout_ids: missing,
      });
    }
  });

  const orphanWorkoutItems = items
    .filter((item) => {
      const workoutId = sourceId(item?.workout_id);
      return workoutId && !workouts.has(workoutId);
    })
    .map((item) => sourceId(item?.id));

  const referencedExerciseIds = new Set(
    items.map((item) => sourceId(item?.exercise_id)).filter(Boolean),
  );
  const missingExerciseIds = [...referencedExerciseIds].filter((id) => !exercises.has(id));
  const conflicts = asArray(corpus?.extraction?.conflicts);

  return {
    complete: missingWorkoutIds.size === 0 && orphanWorkoutItems.length === 0 && conflicts.length === 0,
    counts: {
      programs: asArray(corpus?.programs).length,
      referenced_workouts: new Set(asArray(corpus?.programs).flatMap((program) => asArray(program?.workout_ids).map(sourceId))).size,
      workouts: workouts.size,
      workout_items: items.length,
      exercises: exercises.size,
      comments: asArray(corpus?.comments).length,
    },
    missing_workout_ids: [...missingWorkoutIds],
    incomplete_programs: incompletePrograms,
    orphan_workout_item_ids: orphanWorkoutItems,
    missing_exercise_ids: missingExerciseIds,
    conflicts,
    synthetic_program_ids: asArray(corpus?.extraction?.synthetic_program_ids),
    timeline_repairs: asArray(corpus?.extraction?.timeline_repairs),
  };
}

export function splitTrueCoachCorpus(corpus) {
  const workouts = new Map(asArray(corpus?.workouts).map((value) => [sourceId(value?.id), value]));
  const items = asArray(corpus?.workout_items);
  const comments = asArray(corpus?.comments);
  const exercises = new Map(asArray(corpus?.exercises).map((value) => [sourceId(value?.id), value]));

  return asArray(corpus?.programs).map((program) => {
    const workoutIds = new Set(asArray(program?.workout_ids).map(sourceId).filter(Boolean));
    const programWorkouts = [...workoutIds].map((id) => workouts.get(id)).filter(Boolean);
    const programItems = items.filter((item) => workoutIds.has(sourceId(item?.workout_id)));
    const commentIds = new Set(programWorkouts.flatMap((workout) => asArray(workout?.comment_ids).map(sourceId)));
    const exerciseIds = new Set(programItems.map((item) => sourceId(item?.exercise_id)).filter(Boolean));
    const missingWorkoutIds = [...workoutIds].filter((id) => !workouts.has(id));

    return {
      source: {
        program,
        workouts: programWorkouts,
        workout_items: programItems,
        comments: comments.filter((comment) => commentIds.has(sourceId(comment?.id))),
        exercises: [...exerciseIds].map((id) => exercises.get(id)).filter(Boolean),
      },
      coverage: {
        complete: missingWorkoutIds.length === 0,
        referenced_workout_count: workoutIds.size,
        resolved_workout_count: programWorkouts.length,
        workout_item_count: programItems.length,
        missing_workout_ids: missingWorkoutIds,
      },
    };
  });
}
