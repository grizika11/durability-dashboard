/*
 * Run in TrueCoach DevTools Console, then open each program through the UI.
 * The app keeps responsibility for authentication; this only records JSON
 * responses already returned to the signed-in page.
 */
void (function installTrueCoachCapture() {
  const existing = window.__TRUECOACH_CAPTURE__;
  if (existing?.installed) {
    console.log("TrueCoach capture is already installed.");
    return;
  }

  const capture = {
    installed: true,
    records: [],
    errors: [],
    started_at: new Date().toISOString(),
  };
  window.__TRUECOACH_CAPTURE__ = capture;

  const shouldCapture = (url) => {
    const value = String(url || "");
    return value.includes("/proxy/api/programs")
      || value.includes("/proxy/api/workouts")
      || value.includes("/proxy/api/exercises");
  };

  const pageContext = () => {
    const match = location.pathname.match(/^\/coach\/programs\/(\d+)\/workouts$/);
    return {
      page_url: location.href,
      page_title: document.title,
      page_program_id: match?.[1] || null,
    };
  };

  const record = (url, status, payload, context) => {
    capture.records.push({
      url: String(url),
      status,
      payload,
      captured_at: new Date().toISOString(),
      ...context,
    });
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function captureOpen(method, url, ...rest) {
    this.__truecoachCaptureUrl = url;
    this.__truecoachCaptureContext = pageContext();
    return originalOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function captureSend(...args) {
    if (shouldCapture(this.__truecoachCaptureUrl)) {
      this.addEventListener("load", () => {
        try {
          const payload = JSON.parse(this.responseText);
          record(
            this.__truecoachCaptureUrl,
            this.status,
            payload,
            this.__truecoachCaptureContext || pageContext(),
          );
        } catch (error) {
          capture.errors.push({
            url: String(this.__truecoachCaptureUrl),
            message: error?.message || "Could not parse XHR response",
          });
        }
      });
    }
    return originalSend.apply(this, args);
  };

  const originalFetch = window.fetch?.bind(window);
  if (originalFetch) {
    window.fetch = async (...args) => {
      const context = pageContext();
      const response = await originalFetch(...args);
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url;
      if (shouldCapture(url)) {
        response.clone().json()
          .then((payload) => record(url, response.status, payload, context))
          .catch((error) => capture.errors.push({
            url: String(url),
            message: error?.message || "Could not parse fetch response",
          }));
      }
      return response;
    };
  }

  const uniqueById = (values) => {
    const map = new Map();
    values.forEach((value) => {
      if (value?.id != null) map.set(String(value.id), value);
    });
    return [...map.values()];
  };

  const requestIds = (url) => {
    try {
      return new URL(url, location.origin).searchParams.getAll("ids[]").map(String);
    } catch {
      return [];
    }
  };

  window.__downloadTrueCoachCapture = function downloadTrueCoachCapture() {
    const programs = [];
    const programTags = [];
    const workouts = [];
    const workoutItems = [];
    const comments = [];
    const exercises = [];
    const programWorkoutIds = new Map();
    const programTitles = new Map();

    capture.records.forEach((entry) => {
      const payload = entry.payload || {};
      if (entry.url.includes("/proxy/api/programs")) {
        programs.push(...(payload.programs || []));
        programTags.push(...(payload.program_tags || []));
      }
      if (entry.url.includes("/proxy/api/workouts")) {
        workouts.push(...(payload.workouts || []));
        if (payload.workout) workouts.push(payload.workout);
        workoutItems.push(...(payload.workout_items || []));
        comments.push(...(payload.comments || []));
        if (entry.page_program_id) {
          if (!programWorkoutIds.has(entry.page_program_id)) {
            programWorkoutIds.set(entry.page_program_id, new Set());
          }
          requestIds(entry.url).forEach((id) => programWorkoutIds.get(entry.page_program_id).add(id));
          const title = String(entry.page_title || "").replace(/\s+Workouts\s*\|\s*TrueCoach$/i, "").trim();
          if (title) programTitles.set(entry.page_program_id, title);
        }
      }
      if (entry.url.includes("/proxy/api/exercises")) {
        exercises.push(...(payload.exercises || []));
      }
    });

    workouts.forEach((workout) => {
      const programId = workout?.program_id == null ? null : String(workout.program_id);
      if (!programId) return;
      if (!programWorkoutIds.has(programId)) programWorkoutIds.set(programId, new Set());
      programWorkoutIds.get(programId).add(String(workout.id));
    });

    const programMap = new Map(uniqueById(programs).map((program) => [String(program.id), program]));
    programWorkoutIds.forEach((ids, programId) => {
      const resolved = workouts.filter((workout) => String(workout?.program_id) === programId);
      const highestPosition = Math.max(0, ...resolved.map((workout) => Number(workout?.position) || 0));
      const existingProgram = programMap.get(programId);
      programMap.set(programId, {
        id: Number(programId),
        name: programTitles.get(programId) || existingProgram?.name || `TrueCoach Program ${programId}`,
        description: existingProgram?.description || null,
        highest_position: Number(existingProgram?.highest_position) || highestPosition,
        ...existingProgram,
        workout_ids: [...ids],
      });
    });

    const corpus = {
      format_version: 1,
      source: "truecoach",
      exported_at: new Date().toISOString(),
      programs: [...programMap.values()],
      workouts: uniqueById(workouts),
      workout_items: uniqueById(workoutItems),
      comments: uniqueById(comments),
      exercises: uniqueById(exercises),
      program_tags: uniqueById(programTags),
      capture_errors: capture.errors,
    };

    const resolvedWorkoutIds = new Set(corpus.workouts.map((workout) => String(workout.id)));
    const referencedWorkoutIds = new Set(corpus.programs.flatMap((program) => program.workout_ids || []).map(String));
    const missingWorkoutIds = [...referencedWorkoutIds].filter((id) => !resolvedWorkoutIds.has(id));
    if (missingWorkoutIds.length) {
      console.error(`TrueCoach capture incomplete: ${missingWorkoutIds.length} workouts missing.`, missingWorkoutIds);
      return {
        complete: false,
        programs: corpus.programs.length,
        workouts: corpus.workouts.length,
        missing_workouts: missingWorkoutIds,
      };
    }

    const blob = new Blob([JSON.stringify(corpus, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `truecoach-program-capture-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    console.log(`TrueCoach capture complete: ${corpus.programs.length} programs, ${corpus.workouts.length} workouts, ${corpus.workout_items.length} workout items.`);
    return { complete: true, programs: corpus.programs.length, workouts: corpus.workouts.length };
  };

  console.log("TrueCoach response capture installed. Open each program, then run __downloadTrueCoachCapture().");
})();
