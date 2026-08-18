import { useCallback, useEffect, useMemo, useState } from "react";
import { C } from "../../lib/theme";
import {
  fieldInputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "./programStyles";
import {
  filterProgramsByName,
  formatProgramMeta,
  sourceChip,
} from "./programListModel";
import {
  createDraftFromProgram,
  listProgramsForBuilder,
  userFacingRpcMessage,
} from "./calendar/programBuilderService";

function SourceChip({ source }) {
  const chip = sourceChip(source);
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 10,
        fontWeight: 700,
        color: chip.color,
        background: chip.background,
        borderRadius: 4,
        padding: "2px 6px",
        whiteSpace: "nowrap",
        lineHeight: 1.4,
      }}
    >
      {chip.label}
    </span>
  );
}

/**
 * TrueCoach-style list of all org programs (imported, built, other).
 * Clone opens Workout Builder; Assign jumps to the assign view.
 */
export default function ProgramsView({ organization, onOpenInBuilder, onAssign }) {
  const organizationId = organization?.id;
  const [programs, setPrograms] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cloneError, setCloneError] = useState(null);
  const [cloningId, setCloningId] = useState(null);

  const refresh = useCallback(async () => {
    if (!organizationId) {
      setPrograms([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await listProgramsForBuilder(organizationId);
      setPrograms(rows);
    } catch (e) {
      setError(e);
      setPrograms([]);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const visible = useMemo(
    () => filterProgramsByName(programs, query),
    [programs, query],
  );

  async function handleOpenInBuilder(program) {
    if (!organizationId || !program?.program_id || cloningId != null) return;
    setCloningId(program.program_id);
    setCloneError(null);
    try {
      const result = await createDraftFromProgram(organizationId, program.program_id);
      if (!result?.draft_id) {
        throw new Error("Clone did not return a draft");
      }
      onOpenInBuilder?.(result.draft_id);
    } catch (e) {
      setCloneError(userFacingRpcMessage(e));
    } finally {
      setCloningId(null);
    }
  }

  return (
    <div style={{ maxWidth: 860 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: C.ink, margin: 0 }}>
            Programs
          </h2>
          <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>
            {visible.length} program{visible.length === 1 ? "" : "s"}
          </div>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search programs"
          style={{ ...fieldInputStyle, width: 240 }}
        />
      </div>

      {cloneError && (
        <div style={{ fontSize: 12, color: "#b91c1c", marginBottom: 12 }}>
          {cloneError}
        </div>
      )}

      {loading && (
        <div style={{ fontSize: 13, color: C.muted }}>Loading programs…</div>
      )}

      {!loading && error && (
        <div>
          <div style={{ fontSize: 12, color: "#b91c1c", marginBottom: 10 }}>
            {userFacingRpcMessage(error)}
          </div>
          <button type="button" onClick={refresh} style={secondaryButtonStyle}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && programs.length === 0 && (
        <div style={{ fontSize: 13, color: C.muted }}>
          No programs yet — import one or build one in the Workout Builder.
        </div>
      )}

      {!loading && !error && programs.length > 0 && visible.length === 0 && (
        <div style={{ fontSize: 13, color: C.muted }}>
          No programs match your search.
        </div>
      )}

      {!loading && !error && visible.length > 0 && (
        <div>
          {visible.map((program) => {
            const cloning = cloningId === program.program_id;
            const description = (program.description || "").trim();
            return (
              <div
                key={program.program_id}
                style={{
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  borderRadius: C.radius,
                  padding: 12,
                  marginBottom: 8,
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      border: `1px solid ${C.border}`,
                      borderRadius: 8,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 13,
                      fontWeight: 700,
                      color: C.ink,
                    }}
                  >
                    {Number(program.day_count) || 0}
                  </div>
                  <div style={{ fontSize: 9, color: C.muted, marginTop: 2 }}>days</div>
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>
                      {program.name || `Program ${program.program_id}`}
                    </span>
                    <SourceChip source={program.source} />
                  </div>
                  {description ? (
                    <div
                      style={{
                        fontSize: 11,
                        color: C.sub,
                        marginTop: 2,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {description}
                    </div>
                  ) : null}
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>
                    {formatProgramMeta(program)}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexShrink: 0,
                    marginLeft: "auto",
                  }}
                >
                  <button
                    type="button"
                    disabled={cloningId != null}
                    onClick={() => handleOpenInBuilder(program)}
                    style={{
                      ...primaryButtonStyle,
                      opacity: cloningId != null ? 0.6 : 1,
                      cursor: cloningId != null ? "wait" : "pointer",
                    }}
                  >
                    {cloning ? "Cloning…" : "Open in builder"}
                  </button>
                  <button
                    type="button"
                    disabled={cloningId != null}
                    onClick={() => onAssign?.(program.program_id)}
                    style={{
                      ...secondaryButtonStyle,
                      opacity: cloningId != null ? 0.6 : 1,
                    }}
                  >
                    Assign
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
