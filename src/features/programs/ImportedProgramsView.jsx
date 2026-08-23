import { useCallback, useEffect, useRef, useState } from "react";
import { C, sc, sf } from "../../lib/theme";
import { importTrueCoachProgramBatch } from "./batchImportService";
import {
  formatImportFailure,
  formatImportProgress,
  formatImportSuccess,
} from "./import/importOutcome";
import { prepareTrueCoachImportDocument } from "./import/prepareTrueCoachImport";
import {
  fetchImportedProgram,
  listImportedPrograms,
} from "./programService";
import ProgramImportView from "./builder/ProgramImportView";

const SELECTED_PROGRAM_KEY = "dash_imported_program_id";

function readSavedProgramId() {
  try {
    const raw = sessionStorage.getItem(SELECTED_PROGRAM_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isFinite(id) ? id : null;
  } catch {
    return null;
  }
}

function persistSelectedProgramId(programId) {
  try {
    if (programId == null) sessionStorage.removeItem(SELECTED_PROGRAM_KEY);
    else sessionStorage.setItem(SELECTED_PROGRAM_KEY, String(programId));
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Database-backed Programs list + TrueCoach JSON import.
 * Props: { organization: { id, name } }
 *
 * Selected program_id (not the program object) is persisted in sessionStorage so
 * a browser refresh re-fetches the detail from Supabase.
 */
export default function ImportedProgramsView({ organization }) {
  const organizationId = organization?.id;
  const fileRef = useRef(null);
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [selectedId, setSelectedId] = useState(readSavedProgramId);
  const [selectedProgram, setSelectedProgram] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const refreshList = useCallback(async () => {
    if (!organizationId) {
      setPrograms([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await listImportedPrograms(organizationId);
      setPrograms(rows);
    } catch (e) {
      setError(e.message || "Failed to load programs");
      setPrograms([]);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    refreshList();
  }, [refreshList]);

  const openProgram = useCallback(async (programId) => {
    if (!organizationId || programId == null) return;
    setSelectedId(programId);
    persistSelectedProgramId(programId);
    setDetailLoading(true);
    setError(null);
    try {
      const detail = await fetchImportedProgram(organizationId, programId);
      setSelectedProgram(detail);
    } catch (e) {
      setError(e.message || "Failed to open program");
      setSelectedProgram(null);
      persistSelectedProgramId(null);
      setSelectedId(null);
    } finally {
      setDetailLoading(false);
    }
  }, [organizationId]);

  // After refresh: restore detail from Supabase using the saved program_id only.
  useEffect(() => {
    if (!organizationId || selectedId == null) return;
    if (selectedProgram?.program_id === selectedId) return;
    openProgram(selectedId);
  }, [organizationId, selectedId, selectedProgram?.program_id, openProgram]);

  const clearSelection = () => {
    setSelectedId(null);
    setSelectedProgram(null);
    persistSelectedProgramId(null);
  };

  const onPickFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !organizationId) return;

    setImporting(true);
    setImportProgress(null);
    setError(null);
    setSuccess(null);
    try {
      const text = await file.text();
      let source;
      try {
        source = JSON.parse(text);
      } catch {
        throw new Error("File is not valid JSON.");
      }

      const prepared = prepareTrueCoachImportDocument(source);
      const outcome = await importTrueCoachProgramBatch(
        prepared.entries,
        organizationId,
        {
          onProgress: (event) => {
            if (event.status === "start") setImportProgress(event);
          },
        },
      );

      await refreshList();

      if (!outcome.ok) {
        setError(formatImportFailure({ prepared, outcome }));
        return;
      }

      setSuccess(formatImportSuccess({ prepared, outcome }));
      if (prepared.kind === "single") {
        const programId = outcome.results[0]?.program_id;
        if (programId != null) await openProgram(programId);
      }
    } catch (e) {
      setError(e.message || "Import failed");
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  if (selectedId != null) {
    return (
      <div>
        <button
          type="button"
          onClick={clearSelection}
          style={{
            border: "none",
            background: "transparent",
            color: C.sub,
            fontWeight: 700,
            fontSize: 13,
            cursor: "pointer",
            padding: "0 0 14px",
            fontFamily: "inherit",
          }}
        >
          ← Back to Programs
        </button>
        {error && (
          <div style={{ marginBottom: 12, padding: "10px 12px", borderRadius: 8, background: sf(20), color: sc(20), fontSize: 13, fontWeight: 600 }}>
            {error}
          </div>
        )}
        {detailLoading && <div style={{ color: C.muted, fontSize: 13 }}>Loading program…</div>}
        {!detailLoading && <ProgramImportView program={selectedProgram} />}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 18 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: C.ink, margin: 0 }}>Programs</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: C.sub }}>
            Import a single source program or a full JSON corpus, then open the database-backed copy.
          </p>
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={onPickFile}
          />
          <button
            type="button"
            disabled={!organizationId || importing}
            onClick={() => fileRef.current?.click()}
            style={{
              background: C.lime,
              color: C.ink,
              border: "none",
              borderRadius: 8,
              padding: "10px 14px",
              fontWeight: 800,
              fontSize: 13,
              cursor: importing ? "wait" : "pointer",
              fontFamily: "inherit",
              opacity: !organizationId || importing ? 0.6 : 1,
            }}
          >
            {importing ? formatImportProgress(importProgress) : "Import Source JSON"}
          </button>
        </div>
      </div>

      {success && (
        <div style={{ marginBottom: 12, padding: "10px 12px", borderRadius: 8, background: sf(80), color: sc(80), fontSize: 13, fontWeight: 600 }}>
          {success}
        </div>
      )}
      {error && (
        <div style={{ marginBottom: 12, padding: "10px 12px", borderRadius: 8, background: sf(20), color: sc(20), fontSize: 13, fontWeight: 600 }}>
          {error}
        </div>
      )}

      <div style={{ background: C.surface, borderRadius: C.radius, border: `1px solid ${C.border}`, overflow: "hidden" }}>
        {loading && (
          <div style={{ padding: 24, color: C.muted, fontSize: 13 }}>Loading programs…</div>
        )}
        {!loading && programs.length === 0 && (
          <div style={{ padding: 28, color: C.muted, fontSize: 13 }}>
            No imported programs yet. Choose a sanitized source JSON export to get started.
          </div>
        )}
        {!loading && programs.length > 0 && (
          <div>
            {programs.map((row) => (
              <button
                key={row.program_id}
                type="button"
                onClick={() => openProgram(row.program_id)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  border: "none",
                  borderBottom: `1px solid ${C.border}`,
                  background: C.surface,
                  padding: "16px 20px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>{row.name}</div>
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
                      {row.source_system} · {row.workout_count ?? 0} workouts · {row.exercise_count ?? 0} exercises
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: C.sub, fontWeight: 600, whiteSpace: "nowrap" }}>
                    {row.created_at ? new Date(row.created_at).toLocaleString() : ""}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
