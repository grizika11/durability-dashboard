/*
 * Run this entire file from the DevTools Console while signed in at
 * https://app.truecoach.co/. It performs read-only GET requests and downloads
 * one private JSON corpus. It never reads or stores cookies or auth tokens.
 */
void (async function exportTrueCoachPrograms() {
  const getJson = async (path) => {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Role: "Trainer",
        "X-Requested-With": "XMLHttpRequest",
      },
    });
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}: ${path}`);
    }
    return response.json();
  };

  const uniqueById = (values) => {
    const map = new Map();
    values.forEach((value) => {
      if (value?.id != null) map.set(String(value.id), value);
    });
    return [...map.values()];
  };

  const programs = [];
  const programTags = [];
  let page = 1;
  let totalPages = 1;
  do {
    const payload = await getJson(`/proxy/api/programs?page=${page}&per_page=25`);
    programs.push(...(payload.programs || []));
    programTags.push(...(payload.program_tags || []));
    totalPages = Number(payload.meta?.total_pages) || 1;
    console.log(`TrueCoach export: programs page ${page}/${totalPages}`);
    page += 1;
  } while (page <= totalPages);

  const workoutIds = [...new Set(programs.flatMap((program) => program.workout_ids || []).map(String))];
  const workouts = [];
  const workoutItems = [];
  const comments = [];
  const batchSize = 30;

  for (let start = 0; start < workoutIds.length; start += batchSize) {
    const batch = workoutIds.slice(start, start + batchSize);
    const query = new URLSearchParams();
    batch.forEach((id) => query.append("ids[]", id));
    const payload = await getJson(`/proxy/api/workouts?${query.toString()}`);
    workouts.push(...(payload.workouts || []));
    workoutItems.push(...(payload.workout_items || []));
    comments.push(...(payload.comments || []));
    console.log(`TrueCoach export: workouts ${Math.min(start + batch.length, workoutIds.length)}/${workoutIds.length}`);
  }

  console.log("TrueCoach export: loading exercise library");
  const exercisePayload = await getJson("/proxy/api/exercises");
  const corpus = {
    format_version: 1,
    source: "truecoach",
    exported_at: new Date().toISOString(),
    programs: uniqueById(programs),
    workouts: uniqueById(workouts),
    workout_items: uniqueById(workoutItems),
    comments: uniqueById(comments),
    exercises: uniqueById(exercisePayload.exercises || []),
    program_tags: uniqueById(programTags),
  };

  const resolvedWorkoutIds = new Set(corpus.workouts.map((workout) => String(workout.id)));
  const missingWorkoutIds = workoutIds.filter((id) => !resolvedWorkoutIds.has(id));
  if (missingWorkoutIds.length) {
    throw new Error(`Export incomplete: ${missingWorkoutIds.length} workouts were not returned.`);
  }

  const blob = new Blob([JSON.stringify(corpus, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `truecoach-program-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  console.log(`TrueCoach export complete: ${corpus.programs.length} programs, ${corpus.workouts.length} workouts, ${corpus.workout_items.length} workout items, ${corpus.exercises.length} exercises.`);
})().catch((error) => console.error("TrueCoach export failed:", error));
