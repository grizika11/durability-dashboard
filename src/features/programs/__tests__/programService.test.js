import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/supabase", () => ({
  supabase: {
    rpc: vi.fn(),
  },
}));

import { supabase } from "../../../services/supabase";
import {
  fetchImportedProgram,
  importTrueCoachProgram,
  listImportedPrograms,
} from "../programService";

describe("programService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps persist_program_import success", async () => {
    supabase.rpc.mockResolvedValue({
      data: { ok: true, program_id: 42, created: true, no_op: false },
      error: null,
    });

    const result = await importTrueCoachProgram({ format_version: 1 }, "org-1");
    expect(supabase.rpc).toHaveBeenCalledWith("persist_program_import", {
      p_organization_id: "org-1",
      p_canonical: { format_version: 1 },
    });
    expect(result).toEqual({ ok: true, program_id: 42, created: true, no_op: false });
  });

  it("surfaces SOURCE_CONTENT_CHANGED from persist errors", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "SOURCE_CONTENT_CHANGED: imported source already exists with different content" },
    });

    await expect(importTrueCoachProgram({}, "org-1")).rejects.toThrow(/SOURCE_CONTENT_CHANGED/);
  });

  it("returns an empty list when list_imported_programs is nullish", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: null });
    await expect(listImportedPrograms("org-1")).resolves.toEqual([]);
  });

  it("fetches an imported program detail", async () => {
    supabase.rpc.mockResolvedValue({
      data: { program_id: 7, name: "Example Rich Program", days: [] },
      error: null,
    });

    const detail = await fetchImportedProgram("org-1", 7);
    expect(supabase.rpc).toHaveBeenCalledWith("get_imported_program", {
      p_organization_id: "org-1",
      p_program_id: 7,
    });
    expect(detail.program_id).toBe(7);
  });

  it("propagates list errors", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "Organization administrator access required" },
    });
    await expect(listImportedPrograms("org-1")).rejects.toThrow(
      "Organization administrator access required",
    );
  });
});
