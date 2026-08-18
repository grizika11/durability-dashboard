import { supabase } from "../../../services/supabase";

function rpcError(error, fallback) {
  const message = error?.message || fallback || "Request failed";
  const err = new Error(message);
  err.cause = error;
  err.code = extractErrorCode(message);
  return err;
}

/** Pull known builder error codes from Postgres/PostgREST messages. */
export function extractErrorCode(message) {
  if (!message) return null;
  const codes = [
    "DRAFT_VERSION_CONFLICT",
    "ATHLETE_ALREADY_ASSIGNED",
    "DRAFT_ALREADY_ASSIGNED",
    "DRAFT_PUBLICATION_INCONSISTENT",
    "USER_WORKOUT_GENERATION_MISMATCH",
    "DRAFT_NOT_EDITABLE",
    "INVALID_DRAFT_PAYLOAD",
    "INVALID_SOURCE_COMPONENT",
    "DRAFT_FORMAT_UNSUPPORTED",
    "INVALID_MOVEMENT_REFERENCE",
    "PROGRAM_NOT_PUBLISHED",
    "PROGRAM_NOT_OWNED",
    "PROGRAM_NOT_FOUND",
    "PROGRAM_EMPTY",
    "PROGRAM_TOO_LONG",
    "NO_ATHLETES_SELECTED",
  ];
  return codes.find((code) => message.includes(code)) || null;
}

/** Prefer the human text after `CODE: ` when the backend includes a known code. */
export function userFacingRpcMessage(error) {
  const message = error?.message || String(error || "Request failed");
  const code = error?.code || extractErrorCode(message);
  if (!code) return message;
  const prefix = `${code}:`;
  const idx = message.indexOf(prefix);
  if (idx < 0) return message;
  const rest = message.slice(idx + prefix.length).trim();
  return rest || message;
}

export async function getProgramBuilderComponents(
  organizationId,
  importedProgramId = null,
) {
  const { data, error } = await supabase.rpc("get_program_builder_components", {
    p_organization_id: organizationId,
    p_imported_program_id: importedProgramId,
  });
  if (error) throw rpcError(error, "Failed to load builder components");
  return Array.isArray(data) ? data : [];
}

export async function getProgramBuilderExercises(
  organizationId,
  search = null,
  limit = 200,
) {
  const { data, error } = await supabase.rpc("get_program_builder_exercises", {
    p_organization_id: organizationId,
    p_search: search,
    p_limit: limit,
  });
  if (error) throw rpcError(error, "Failed to load builder exercises");
  return Array.isArray(data) ? data : [];
}

export async function getProgramBuilderWorkouts(
  organizationId,
  importedProgramId = null,
) {
  const { data, error } = await supabase.rpc("get_program_builder_workouts", {
    p_organization_id: organizationId,
    p_imported_program_id: importedProgramId,
  });
  if (error) throw rpcError(error, "Failed to load builder workouts");
  return Array.isArray(data) ? data : [];
}

export async function createProgramBuilderDraft(organizationId, name) {
  const { data, error } = await supabase.rpc("create_program_builder_draft", {
    p_organization_id: organizationId,
    p_name: name,
  });
  if (error) throw rpcError(error, "Failed to create draft");
  return data;
}

export async function saveProgramBuilderDraft(
  organizationId,
  draftId,
  expectedVersion,
  draftPayload,
) {
  const { data, error } = await supabase.rpc("save_program_builder_draft", {
    p_organization_id: organizationId,
    p_draft_id: draftId,
    p_expected_version: expectedVersion,
    p_draft_payload: draftPayload,
  });
  if (error) throw rpcError(error, "Failed to save draft");
  return data;
}

export async function listProgramBuilderDrafts(organizationId) {
  const { data, error } = await supabase.rpc("list_program_builder_drafts", {
    p_organization_id: organizationId,
  });
  if (error) throw rpcError(error, "Failed to list drafts");
  return Array.isArray(data) ? data : [];
}

export async function getProgramBuilderDraft(organizationId, draftId) {
  const { data, error } = await supabase.rpc("get_program_builder_draft", {
    p_organization_id: organizationId,
    p_draft_id: draftId,
  });
  if (error) throw rpcError(error, "Failed to load draft");
  return data;
}

export async function publishProgramDraft({
  organizationId,
  draftId,
  expectedVersion,
}) {
  const { data, error } = await supabase.rpc("publish_program_draft", {
    p_organization_id: organizationId,
    p_draft_id: draftId,
    p_expected_version: expectedVersion,
  });
  if (error) throw rpcError(error, "Failed to publish program");
  return data;
}

export async function listProgramsForBuilder(organizationId) {
  const { data, error } = await supabase.rpc("list_programs_for_builder", {
    p_organization_id: organizationId,
  });
  if (error) throw rpcError(error, "Failed to list programs");
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.programs)) return data.programs;
  return [];
}

export async function createDraftFromProgram(organizationId, programId, name) {
  const args = {
    p_organization_id: organizationId,
    p_program_id: programId,
  };
  if (name != null && String(name).trim() !== "") {
    args.p_name = name;
  }
  const { data, error } = await supabase.rpc("create_draft_from_program", args);
  if (error) throw rpcError(error, "Failed to clone program");
  return data;
}

export async function assignPublishedProgram({
  organizationId,
  programId,
  athleteIds,
  startDate,
}) {
  const { data, error } = await supabase.rpc("assign_published_program", {
    p_organization_id: organizationId,
    p_program_id: programId,
    p_athlete_ids: athleteIds,
    p_start_date: startDate,
  });
  if (error) throw rpcError(error, "Failed to assign program");
  if (
    data?.ok === false
    && Array.isArray(data?.results)
    && data.results.length > 0
  ) {
    return data;
  }
  if (data?.ok === false) {
    throw rpcError(
      { message: "Failed to assign program" },
      "Failed to assign program",
    );
  }
  return data;
}

export async function listProgramBuilderAssignments(organizationId, draftId = null) {
  const { data, error } = await supabase.rpc("list_program_builder_assignments", {
    p_organization_id: organizationId,
    p_draft_id: draftId,
  });
  if (error) throw rpcError(error, "Failed to list assignments");
  return Array.isArray(data) ? data : [];
}

/** Offline Wave-1 shaped fixture; Wave 2/3 should prefer live RPC data. */
export const FIXTURE_COMPONENTS = [
  {
    movement_block_id: 101,
    source_program_id: 6,
    source_program_name: "Example Rich Program",
    source_workout_id: 1,
    source_workout_title: "Lower Body Strength",
    source_day: 1,
    component_type: "linked_set",
    component_name: "Squat + Lunge",
    description: null,
    block_order: 1,
    exercise_count: 2,
    prescription_preview: "Back Squat · 3×8; Reverse Lunge · 3×8",
  },
  {
    movement_block_id: 102,
    source_program_id: 6,
    source_program_name: "Example Rich Program",
    source_workout_id: 1,
    source_workout_title: "Lower Body Strength",
    source_day: 1,
    component_type: "single",
    component_name: "Romanian Deadlift",
    description: null,
    block_order: 2,
    exercise_count: 1,
    prescription_preview: "Romanian Deadlift · 3×10",
  },
  {
    movement_block_id: 103,
    source_program_id: 6,
    source_program_name: "Example Rich Program",
    source_workout_id: 2,
    source_workout_title: "Upper Body",
    source_day: 3,
    component_type: "circuit",
    component_name: "Push Circuit",
    description: null,
    block_order: 1,
    exercise_count: 3,
    prescription_preview: "Push-Up · 3×12; Row · 3×12; Curl · 3×12",
  },
  {
    movement_block_id: 104,
    source_program_id: 6,
    source_program_name: "Example Rich Program",
    source_workout_id: 2,
    source_workout_title: "Upper Body",
    source_day: 3,
    component_type: "linked_set",
    component_name: "Pull Pair",
    description: null,
    block_order: 2,
    exercise_count: 2,
    prescription_preview: "Pull-Up · 3×6; Face Pull · 3×12",
  },
];
