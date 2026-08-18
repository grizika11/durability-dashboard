import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../services/supabase", () => ({
  supabase: {
    rpc: vi.fn(),
  },
}));

import { supabase } from "../../../../services/supabase";
import {
  assignPublishedProgram,
  createProgramBuilderDraft,
  createDraftFromProgram,
  extractErrorCode,
  getProgramBuilderComponents,
  getProgramBuilderDraft,
  getProgramBuilderExercises,
  getProgramBuilderWorkouts,
  listProgramBuilderAssignments,
  listProgramBuilderDrafts,
  listProgramsForBuilder,
  publishProgramDraft,
  saveProgramBuilderDraft,
  userFacingRpcMessage,
} from "../programBuilderService";

describe("programBuilderService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses frozen RPC parameter names for component listing", async () => {
    supabase.rpc.mockResolvedValue({ data: [], error: null });
    await getProgramBuilderComponents("org-1", 6);
    expect(supabase.rpc).toHaveBeenCalledWith("get_program_builder_components", {
      p_organization_id: "org-1",
      p_imported_program_id: 6,
    });

    await getProgramBuilderComponents("org-1");
    expect(supabase.rpc).toHaveBeenCalledWith("get_program_builder_components", {
      p_organization_id: "org-1",
      p_imported_program_id: null,
    });
  });

  it("uses frozen RPC parameter names for exercises and workouts", async () => {
    supabase.rpc.mockResolvedValue({ data: [], error: null });

    await getProgramBuilderExercises("org-1", "squat", 50);
    expect(supabase.rpc).toHaveBeenCalledWith("get_program_builder_exercises", {
      p_organization_id: "org-1",
      p_search: "squat",
      p_limit: 50,
    });

    await getProgramBuilderWorkouts("org-1", 6);
    expect(supabase.rpc).toHaveBeenCalledWith("get_program_builder_workouts", {
      p_organization_id: "org-1",
      p_imported_program_id: 6,
    });

    await getProgramBuilderWorkouts("org-1");
    expect(supabase.rpc).toHaveBeenCalledWith("get_program_builder_workouts", {
      p_organization_id: "org-1",
      p_imported_program_id: null,
    });
  });

  it("uses frozen RPC parameter names for draft create/save/list/get", async () => {
    supabase.rpc.mockResolvedValue({ data: { ok: true }, error: null });

    await createProgramBuilderDraft("org-1", "Draft");
    expect(supabase.rpc).toHaveBeenCalledWith("create_program_builder_draft", {
      p_organization_id: "org-1",
      p_name: "Draft",
    });

    await saveProgramBuilderDraft("org-1", "draft-1", 2, { format_version: 2 });
    expect(supabase.rpc).toHaveBeenCalledWith("save_program_builder_draft", {
      p_organization_id: "org-1",
      p_draft_id: "draft-1",
      p_expected_version: 2,
      p_draft_payload: { format_version: 2 },
    });

    await listProgramBuilderDrafts("org-1");
    expect(supabase.rpc).toHaveBeenCalledWith("list_program_builder_drafts", {
      p_organization_id: "org-1",
    });

    await getProgramBuilderDraft("org-1", "draft-1");
    expect(supabase.rpc).toHaveBeenCalledWith("get_program_builder_draft", {
      p_organization_id: "org-1",
      p_draft_id: "draft-1",
    });
  });

  it("uses frozen RPC parameter names for publish/assign and assignment list", async () => {
    supabase.rpc.mockResolvedValue({ data: { ok: true }, error: null });
    await publishProgramDraft({
      organizationId: "org-1",
      draftId: "draft-1",
      expectedVersion: 3,
    });
    expect(supabase.rpc).toHaveBeenCalledWith("publish_program_draft", {
      p_organization_id: "org-1",
      p_draft_id: "draft-1",
      p_expected_version: 3,
    });

    await assignPublishedProgram({
      organizationId: "org-1",
      programId: 9,
      athleteIds: ["a1", "a2"],
      startDate: "2026-08-10",
    });
    expect(supabase.rpc).toHaveBeenCalledWith("assign_published_program", {
      p_organization_id: "org-1",
      p_program_id: 9,
      p_athlete_ids: ["a1", "a2"],
      p_start_date: "2026-08-10",
    });

    await listProgramBuilderAssignments("org-1", "draft-1");
    expect(supabase.rpc).toHaveBeenCalledWith("list_program_builder_assignments", {
      p_organization_id: "org-1",
      p_draft_id: "draft-1",
    });
  });

  it("surfaces DRAFT_VERSION_CONFLICT to callers", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "DRAFT_VERSION_CONFLICT: expected version 1, actual 2" },
    });
    await expect(
      saveProgramBuilderDraft("org-1", "draft-1", 1, { format_version: 2 }),
    ).rejects.toMatchObject({
      message: expect.stringContaining("DRAFT_VERSION_CONFLICT"),
      code: "DRAFT_VERSION_CONFLICT",
    });
  });

  it("extracts known error codes from messages", () => {
    expect(extractErrorCode("DRAFT_VERSION_CONFLICT: stale")).toBe("DRAFT_VERSION_CONFLICT");
    expect(extractErrorCode("DRAFT_FORMAT_UNSUPPORTED: format_version must be 2")).toBe(
      "DRAFT_FORMAT_UNSUPPORTED",
    );
    expect(extractErrorCode("INVALID_MOVEMENT_REFERENCE: unknown movement_id")).toBe(
      "INVALID_MOVEMENT_REFERENCE",
    );
    expect(extractErrorCode("PROGRAM_NOT_PUBLISHED: program is not published")).toBe(
      "PROGRAM_NOT_PUBLISHED",
    );
    expect(extractErrorCode("PROGRAM_NOT_FOUND: program was not found")).toBe("PROGRAM_NOT_FOUND");
    expect(extractErrorCode("PROGRAM_EMPTY: program has no workouts")).toBe("PROGRAM_EMPTY");
    expect(extractErrorCode("PROGRAM_TOO_LONG: program exceeds the builder limit")).toBe(
      "PROGRAM_TOO_LONG",
    );
    expect(extractErrorCode("NO_ATHLETES_SELECTED: pick at least one athlete")).toBe(
      "NO_ATHLETES_SELECTED",
    );
    expect(extractErrorCode("ATHLETE_ALREADY_ASSIGNED: athlete already has a live program")).toBe(
      "ATHLETE_ALREADY_ASSIGNED",
    );
    expect(extractErrorCode("nope")).toBeNull();
  });

  it("unwraps list_programs_for_builder payload", async () => {
    supabase.rpc.mockResolvedValue({
      data: {
        ok: true,
        programs: [{ program_id: 9, name: "Strength", source: "import" }],
      },
      error: null,
    });
    await expect(listProgramsForBuilder("org-1")).resolves.toEqual([
      { program_id: 9, name: "Strength", source: "import" },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith("list_programs_for_builder", {
      p_organization_id: "org-1",
    });

    supabase.rpc.mockResolvedValue({ data: null, error: null });
    await expect(listProgramsForBuilder("org-1")).resolves.toEqual([]);
  });

  it("clones a program into a builder draft without a custom name", async () => {
    supabase.rpc.mockResolvedValue({
      data: { ok: true, draft_id: "d1", source_program_id: 9 },
      error: null,
    });
    await expect(createDraftFromProgram("org-1", 9)).resolves.toMatchObject({
      draft_id: "d1",
      source_program_id: 9,
    });
    expect(supabase.rpc).toHaveBeenCalledWith("create_draft_from_program", {
      p_organization_id: "org-1",
      p_program_id: 9,
    });

    await createDraftFromProgram("org-1", 9, "Custom Copy");
    expect(supabase.rpc).toHaveBeenCalledWith("create_draft_from_program", {
      p_organization_id: "org-1",
      p_program_id: 9,
      p_name: "Custom Copy",
    });
  });

  it("surfaces PROGRAM_TOO_LONG from clone errors", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "PROGRAM_TOO_LONG: This program is too long to open in the builder." },
    });
    await expect(createDraftFromProgram("org-1", 9)).rejects.toMatchObject({
      message: expect.stringContaining("PROGRAM_TOO_LONG"),
      code: "PROGRAM_TOO_LONG",
    });
  });

  it("returns partial assign payloads with ok false instead of throwing", async () => {
    const payload = {
      ok: false,
      requested: 2,
      assigned: 1,
      skipped: 0,
      failed: 1,
      results: [
        { athlete_id: "a1", status: "assigned" },
        { athlete_id: "a2", status: "USER_WORKOUT_GENERATION_MISMATCH" },
      ],
    };
    supabase.rpc.mockResolvedValue({ data: payload, error: null });
    await expect(
      assignPublishedProgram({
        organizationId: "org-1",
        programId: 9,
        athleteIds: ["a1", "a2"],
        startDate: "2026-08-10",
      }),
    ).resolves.toEqual(payload);
  });

  it("throws when ok false without per-athlete results", async () => {
    supabase.rpc.mockResolvedValue({ data: { ok: false }, error: null });
    await expect(
      assignPublishedProgram({
        organizationId: "org-1",
        programId: 9,
        athleteIds: ["a1"],
        startDate: "2026-08-10",
      }),
    ).rejects.toThrow("Failed to assign program");
  });

  it("strips known RPC codes for user-facing clone messages", () => {
    expect(
      userFacingRpcMessage({
        message: "PROGRAM_EMPTY: This program has no workouts to clone.",
        code: "PROGRAM_EMPTY",
      }),
    ).toBe("This program has no workouts to clone.");
    expect(userFacingRpcMessage({ message: "plain failure" })).toBe("plain failure");
  });
});
