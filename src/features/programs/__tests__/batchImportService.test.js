import { beforeEach, describe, expect, it, vi } from "vitest";
import { importTrueCoachProgramBatch } from "../batchImportService";

function entry(id, name = `Program ${id}`) {
  return {
    sourceProgramId: id,
    name,
    warningCount: 0,
    canonical: {
      format_version: 1,
      source: { system: "truecoach", program_id: id, program_name: name },
      program: { source_id: id, name },
    },
  };
}

describe("importTrueCoachProgramBatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("imports sequentially in source order", async () => {
    const order = [];
    const importProgram = vi.fn(async (canonical) => {
      order.push(canonical.source.program_id);
      return { ok: true, program_id: order.length, created: true, no_op: false };
    });

    const result = await importTrueCoachProgramBatch(
      [entry("a"), entry("b"), entry("c")],
      "org-1",
      { importProgram },
    );

    expect(order).toEqual(["a", "b", "c"]);
    expect(importProgram).toHaveBeenCalledTimes(3);
    expect(importProgram.mock.calls[0][1]).toBe("org-1");
    expect(result.ok).toBe(true);
    expect(result.total).toBe(3);
    expect(result.completed).toBe(3);
    expect(result.failure).toBeNull();
  });

  it("counts created imports separately from idempotent no_op results", async () => {
    const importProgram = vi.fn(async (canonical) => {
      if (canonical.source.program_id === "existing") {
        return { ok: true, program_id: 1, created: false, no_op: true };
      }
      return { ok: true, program_id: 2, created: true, no_op: false };
    });

    const result = await importTrueCoachProgramBatch(
      [entry("fresh"), entry("existing")],
      "org-1",
      { importProgram },
    );

    expect(result).toMatchObject({
      ok: true,
      total: 2,
      completed: 2,
      created: 1,
      noOp: 1,
      failure: null,
    });
  });

  it("stops at the first RPC failure and keeps partial results", async () => {
    const importProgram = vi.fn(async (canonical) => {
      if (canonical.source.program_id === "b") {
        throw new Error("SOURCE_CONTENT_CHANGED");
      }
      return { ok: true, program_id: 10, created: true, no_op: false };
    });

    const entries = [entry("a"), entry("b"), entry("c")];
    const result = await importTrueCoachProgramBatch(entries, "org-1", { importProgram });

    expect(importProgram).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(false);
    expect(result.completed).toBe(1);
    expect(result.created).toBe(1);
    expect(result.noOp).toBe(0);
    expect(result.results).toEqual([
      { ok: true, program_id: 10, created: true, no_op: false },
    ]);
    expect(result.failure).toMatchObject({
      index: 1,
      entry: entries[1],
    });
    expect(result.failure.error).toBeInstanceOf(Error);
    expect(result.failure.error.message).toBe("SOURCE_CONTENT_CHANGED");
  });

  it("emits progress before an entry starts and after it succeeds or fails", async () => {
    const events = [];
    const importProgram = vi.fn(async (canonical) => {
      if (canonical.source.program_id === "b") {
        throw new Error("boom");
      }
      return { ok: true, program_id: 3, created: true, no_op: false };
    });

    await importTrueCoachProgramBatch(
      [entry("a"), entry("b")],
      "org-1",
      {
        importProgram,
        onProgress: (event) => events.push(event.status),
      },
    );

    expect(events).toEqual(["start", "success", "start", "failure"]);
  });

  it("retries safely when completed programs return no_op", async () => {
    const persisted = new Set();
    const importProgram = vi.fn(async (canonical) => {
      const id = canonical.source.program_id;
      if (persisted.has(id)) {
        return { ok: true, program_id: 99, created: false, no_op: true };
      }
      persisted.add(id);
      return { ok: true, program_id: persisted.size, created: true, no_op: false };
    });

    const entries = [entry("a"), entry("b")];
    const first = await importTrueCoachProgramBatch(entries, "org-1", { importProgram });
    const second = await importTrueCoachProgramBatch(entries, "org-1", { importProgram });

    expect(first).toMatchObject({ ok: true, created: 2, noOp: 0, completed: 2 });
    expect(second).toMatchObject({ ok: true, created: 0, noOp: 2, completed: 2 });
    expect(importProgram).toHaveBeenCalledTimes(4);
  });
});
