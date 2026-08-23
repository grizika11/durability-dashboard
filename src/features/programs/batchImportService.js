import { importTrueCoachProgram } from "./programService";

function emitProgress(onProgress, payload) {
  onProgress?.(payload);
}

/**
 * Persist prepared TrueCoach import entries one program at a time.
 * Stops at the first RPC failure and leaves earlier successes in `results`.
 */
export async function importTrueCoachProgramBatch(
  entries,
  organizationId,
  {
    onProgress,
    importProgram = importTrueCoachProgram,
  } = {},
) {
  const list = Array.isArray(entries) ? entries : [];
  const total = list.length;
  const results = [];
  let created = 0;
  let noOp = 0;

  for (let index = 0; index < list.length; index += 1) {
    const entry = list[index];
    emitProgress(onProgress, {
      status: "start",
      index,
      total,
      entry,
      completed: results.length,
      created,
      noOp,
    });

    try {
      const result = await importProgram(entry.canonical, organizationId);
      results.push(result);
      if (result?.no_op) noOp += 1;
      else if (result?.created) created += 1;

      emitProgress(onProgress, {
        status: "success",
        index,
        total,
        entry,
        result,
        completed: results.length,
        created,
        noOp,
      });
    } catch (error) {
      emitProgress(onProgress, {
        status: "failure",
        index,
        total,
        entry,
        error,
        completed: results.length,
        created,
        noOp,
      });
      return {
        ok: false,
        total,
        completed: results.length,
        created,
        noOp,
        results,
        failure: { index, entry, error },
      };
    }
  }

  return {
    ok: true,
    total,
    completed: results.length,
    created,
    noOp,
    results,
    failure: null,
  };
}
