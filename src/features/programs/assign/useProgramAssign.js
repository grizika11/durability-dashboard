import { useEffect, useState } from "react";
import { listProgramsForBuilder, assignPublishedProgram } from "../calendar/programBuilderService";
import {
  clearSelection,
  groupAssignmentResults,
  previewSchedule,
  selectAllAthletes,
  selectedAthleteIds,
  selectionCount,
  todayCalendarDate,
  toggleAthlete,
  workoutDayIndexesForProgram,
} from "./assignmentModel";
import { assignCopy, athleteDisplayName } from "./assignLabels";

// Owns the assign session: program/date/selection truth and the commit action.
// UI-ephemeral state (confirming flag) stays in useState here.
//
// The view layer renders what this returns and calls the actions — it holds no
// assignment logic of its own.
export function useProgramAssign({ organization, athletes, initialProgramId }) {
  const organizationId = organization?.id;

  // Session truth
  const [programs, setPrograms] = useState([]);
  const [programId, setProgramId] = useState(
    initialProgramId != null ? String(initialProgramId) : "",
  );
  const [startDate, setStartDate] = useState(() => todayCalendarDate());
  const [selection, setSelection] = useState(() => clearSelection());
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  // UI-ephemeral
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const selectedProgram = programs.find(
    (p) => String(p.program_id) === String(programId),
  );
  const athleteList = athletes || [];
  const athleteIds = athleteList.map((a) => a.id);
  const schedulePreview = previewSchedule(
    startDate,
    workoutDayIndexesForProgram(selectedProgram),
  );
  const groupedResults = results ? groupAssignmentResults(results.results || []) : null;
  const selectedCount = selectionCount(selection);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!organizationId) return;
      setLoading(true);
      setError(null);
      try {
        const rows = await listProgramsForBuilder(organizationId);
        if (!cancelled) {
          setPrograms(rows);
          const preset =
            initialProgramId != null
              ? rows.find((p) => String(p.program_id) === String(initialProgramId))
              : null;
          if (preset) {
            setProgramId(String(preset.program_id));
          } else if (rows.length) {
            const current = rows.find((p) => String(p.program_id) === String(programId));
            if (!current) setProgramId(String(rows[0].program_id));
          }
        }
      } catch (e) {
        if (!cancelled) setError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
    // programId / initialProgramId: seed default once on load; remount when
    // the dashboard passes a new preset via key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  function toggle(athleteId) {
    setSelection((prev) => toggleAthlete(prev, athleteId));
  }

  function selectAll() {
    setSelection(selectAllAthletes(athleteIds));
  }

  function clearAll() {
    setSelection(clearSelection());
  }

  async function commit() {
    if (!organizationId || !selectedProgram || !selectedCount || !startDate) return;
    const ok = window.confirm(
      assignCopy.confirmBulk(selectedCount, selectedProgram.name || "program"),
    );
    if (!ok) return;

    setConfirming(true);
    setError(null);
    setResults(null);
    try {
      const outcome = await assignPublishedProgram({
        organizationId,
        programId: Number(selectedProgram.program_id),
        athleteIds: selectedAthleteIds(selection),
        startDate,
      });
      setResults(outcome);
      if (outcome?.ok === false) {
        setError(new Error("Some athletes could not be assigned"));
      }
    } catch (e) {
      setError(e);
    } finally {
      setConfirming(false);
    }
  }

  return {
    loading,
    confirming,
    error,
    programs,
    programId,
    setProgramId,
    selectedProgram,
    startDate,
    setStartDate,
    athleteList,
    athletesLoading: athletes == null,
    selection,
    selectedCount,
    toggle,
    selectAll,
    clearAll,
    schedulePreview,
    results,
    groupedResults,
    commit,
    athleteDisplayName,
    assignCopy,
  };
}
