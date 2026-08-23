/*
 * Run in the TrueCoach DevTools Console after truecoach-browser-capture.js.
 * It opens every program through TrueCoach's own UI so the capture interceptor
 * can record the authenticated workout responses, then returns to the list.
 */
void (function installTrueCoachSweep() {
  const capture = window.__TRUECOACH_CAPTURE__;
  if (!capture?.installed) {
    throw new Error("Install truecoach-browser-capture.js before running the sweep.");
  }

  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
  const waitFor = async (predicate, label, timeout = 20000) => {
    const startedAt = Date.now();
    while (!predicate()) {
      if (Date.now() - startedAt > timeout) throw new Error(`Timed out waiting for ${label}.`);
      await wait(150);
    }
  };

  const programHrefs = () => [...new Set(
    [...document.querySelectorAll('a[href*="/coach/programs/"]')]
      .map((link) => link.href)
      .filter((href) => /^https:\/\/app\.truecoach\.co\/coach\/programs\/\d+\/workouts$/.test(href)),
  )];

  const waitForResponses = async () => {
    const minimumWaitUntil = Date.now() + 1800;
    let lastCount = capture.records.length;
    let lastChangeAt = Date.now();
    while (Date.now() - lastChangeAt < 1200 || Date.now() < minimumWaitUntil) {
      await wait(200);
      if (capture.records.length !== lastCount) {
        lastCount = capture.records.length;
        lastChangeAt = Date.now();
      }
      if (Date.now() - minimumWaitUntil > 15000) break;
    }
  };

  const returnToPrograms = async () => {
    history.back();
    await waitFor(() => location.pathname === "/coach/programs", "the Programs list");
    await waitFor(() => programHrefs().length > 0, "program rows");
    await wait(350);
  };

  const openProgram = async (href) => {
    const pathname = new URL(href).pathname;
    const link = [...document.querySelectorAll("a")].find((candidate) => candidate.href === href);
    if (!link) throw new Error(`Could not find program link ${href}.`);
    link.click();
    await waitFor(() => location.pathname === pathname, pathname);
    await waitFor(() => /Workouts\s*\|\s*TrueCoach$/i.test(document.title), `the title for ${pathname}`);
    await waitForResponses();
    await returnToPrograms();
  };

  const selectPage = async (pageNumber) => {
    if (pageNumber === 1) return;
    const currentHrefs = programHrefs().join("|");
    const button = [...document.querySelectorAll("button")]
      .find((candidate) => candidate.textContent.trim() === String(pageNumber));
    if (!button) throw new Error(`Could not find pagination button ${pageNumber}.`);
    button.click();
    await waitFor(
      () => programHrefs().length > 0 && programHrefs().join("|") !== currentHrefs,
      `program page ${pageNumber}`,
    );
    await wait(500);
  };

  window.__runTrueCoachCapture = async function runTrueCoachCapture() {
    if (capture.sweep?.running) return capture.sweep;
    capture.sweep = {
      running: true,
      started_at: new Date().toISOString(),
      completed_programs: [],
      failed_programs: [],
    };

    try {
      await waitFor(() => location.pathname === "/coach/programs", "the Programs list");
      for (const pageNumber of [1, 2]) {
        await selectPage(pageNumber);
        const hrefs = programHrefs();
        console.log(`TrueCoach capture: page ${pageNumber}, ${hrefs.length} programs.`);
        for (const href of hrefs) {
          try {
            await openProgram(href);
            capture.sweep.completed_programs.push(href);
            console.log(
              `TrueCoach capture: ${capture.sweep.completed_programs.length}/48 programs, ${capture.records.length} responses.`,
            );
          } catch (error) {
            capture.sweep.failed_programs.push({ href, message: error?.message || String(error) });
            console.error(`TrueCoach capture failed for ${href}.`, error);
            if (location.pathname !== "/coach/programs") await returnToPrograms();
          }
        }
      }
    } finally {
      capture.sweep.running = false;
      capture.sweep.finished_at = new Date().toISOString();
    }

    console.log(
      `TrueCoach sweep finished: ${capture.sweep.completed_programs.length} opened, ${capture.sweep.failed_programs.length} failed.`,
    );
    return capture.sweep;
  };

  console.log("TrueCoach sweep installed. Run __runTrueCoachCapture().");
})();
