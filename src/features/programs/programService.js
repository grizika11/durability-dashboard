import { supabase } from "../../services/supabase";

function rpcError(error, fallback) {
  const message = error?.message || fallback || "Request failed";
  const err = new Error(message);
  err.cause = error;
  return err;
}

/**
 * Persist a canonical TrueCoach program via the local import RPC.
 * @returns {{ ok: boolean, program_id: number, created: boolean, no_op: boolean }}
 */
export async function importTrueCoachProgram(canonical, organizationId) {
  const { data, error } = await supabase.rpc("persist_program_import", {
    p_organization_id: organizationId,
    p_canonical: canonical,
  });
  if (error) {
    throw rpcError(error, "Failed to import program");
  }
  return data;
}

/** @returns {Promise<Array>} */
export async function listImportedPrograms(organizationId) {
  const { data, error } = await supabase.rpc("list_imported_programs", {
    p_organization_id: organizationId,
  });
  if (error) {
    throw rpcError(error, "Failed to list imported programs");
  }
  return Array.isArray(data) ? data : [];
}

/** @returns {Promise<object>} */
export async function fetchImportedProgram(organizationId, programId) {
  const { data, error } = await supabase.rpc("get_imported_program", {
    p_organization_id: organizationId,
    p_program_id: programId,
  });
  if (error) {
    throw rpcError(error, "Failed to load imported program");
  }
  return data;
}
