import { useEffect, useMemo, useState } from "react";
import { C } from "../../../lib/theme";
import {
  fieldInputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "../programStyles";
import LibraryDetailModal from "./LibraryDetailModal";
import ProgramCalendar from "./ProgramCalendar";
import ProgramComponentLibrary from "./ProgramComponentLibrary";
import {
  addComponentToDay,
  addComponentsToDay,
  addExerciseToComponent,
  addWeek,
  absorbComponentIntoComponent,
  componentFromBlock,
  componentFromExercise,
  componentFromWorkout,
  duplicateWeek,
  extractItemToDay,
  moveComponent,
  moveComponents,
  moveItemToComponent,
  removeComponent,
  removeComponentItem,
  removeComponents,
  removeWeek,
  setDayWorkoutTitle,
  setDraftName,
  summarizeDraft,
  reorderComponentItems,
  updateComponentItem,
  updateComponentName,
} from "./calendarDraftModel";
import {
  getProgramBuilderComponents,
  getProgramBuilderExercises,
  getProgramBuilderWorkouts,
  publishProgramDraft,
} from "./programBuilderService";
import { listImportedPrograms } from "../programService";
import { useCalendarDraft } from "./useCalendarDraft";

function selectedKeyFor(selection) {
  if (!selection) return null;
  if (selection.tab === "exercises") return `ex-${selection.item.movement_id}`;
  if (selection.tab === "blocks") return `bl-${selection.item.movement_block_id}`;
  return `wk-${selection.item.program_workout_id}`;
}

/**
 * Database-backed program calendar builder (format v2 authoring UI).
 * Assignment lives on a separate screen (WP8).
 */
export default function ProgramCalendarBuilder({ organization, initialDraftId, onAssignProgram }) {
  const organizationId = organization?.id;
  const {
    draft,
    draftId,
    version,
    isSaved,
    loading: draftLoading,
    error: draftError,
    save,
    setDraft,
  } = useCalendarDraft(organizationId, initialDraftId);

  const [tab, setTab] = useState("exercises");
  const [search, setSearch] = useState("");
  const [sourceProgramId, setSourceProgramId] = useState(null);
  const [importedPrograms, setImportedPrograms] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [selection, setSelection] = useState(null);
  const [inspecting, setInspecting] = useState(null);
  const [dragOverDay, setDragOverDay] = useState(null);
  const [insertAt, setInsertAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState(null);
  const [publishResult, setPublishResult] = useState(null);
  const [placementNotice, setPlacementNotice] = useState(null);

  useEffect(() => {
    if (!placementNotice) return undefined;
    const timer = setTimeout(() => setPlacementNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [placementNotice]);

  const summary = useMemo(() => summarizeDraft(draft), [draft]);
  const hasComponents = summary.componentCount > 0;
  const publishDisabledReason = !hasComponents
    ? "Add a component to publish"
    : publishing || saving || draftLoading
      ? "Publish in progress…"
      : null;
  const canPublish = hasComponents && !publishing && !saving && !draftLoading;

  useEffect(() => {
    let cancelled = false;
    async function loadPrograms() {
      if (!organizationId) return;
      try {
        const programs = await listImportedPrograms(organizationId);
        if (cancelled) return;
        setImportedPrograms(programs);
        setSourceProgramId((prev) => prev || programs[0]?.program_id || null);
      } catch (e) {
        if (!cancelled) setError(e);
      }
    }
    loadPrograms();
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  useEffect(() => {
    let cancelled = false;
    async function loadLibrary() {
      if (!organizationId) return;
      setLibraryLoading(true);
      setError(null);
      try {
        if (tab === "exercises") {
          const rows = await getProgramBuilderExercises(
            organizationId,
            search.trim() || null,
            200,
          );
          if (!cancelled) setExercises(rows);
        } else if (tab === "blocks") {
          const rows = await getProgramBuilderComponents(
            organizationId,
            sourceProgramId || null,
          );
          const filtered = search.trim()
            ? rows.filter((r) =>
                `${r.component_name || ""} ${r.prescription_preview || ""}`
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )
            : rows;
          if (!cancelled) setBlocks(filtered);
        } else {
          const rows = await getProgramBuilderWorkouts(
            organizationId,
            sourceProgramId || null,
          );
          const filtered = search.trim()
            ? rows.filter((r) =>
                `${r.title || ""} ${r.program_name || ""}`
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )
            : rows;
          if (!cancelled) setWorkouts(filtered);
        }
      } catch (e) {
        if (!cancelled) setError(e);
      } finally {
        if (!cancelled) setLibraryLoading(false);
      }
    }
    loadLibrary();
    return () => {
      cancelled = true;
    };
  }, [organizationId, tab, search, sourceProgramId]);

  function placeLibraryItem(dayNumber, tabId, item, insertAt, groupOverride) {
    if (tabId === "exercises") {
      setDraft(
        addComponentToDay(
          draft,
          dayNumber,
          componentFromExercise(item),
          insertAt,
          groupOverride,
        ),
      );
    } else if (tabId === "blocks") {
      setDraft(
        addComponentToDay(draft, dayNumber, componentFromBlock(item), insertAt, groupOverride),
      );
    } else {
      const expanded = componentFromWorkout(item);
      let next = addComponentsToDay(draft, dayNumber, expanded, insertAt);
      const day = next.days.find((d) => d.day_number === dayNumber);
      const workoutName = item.title || item.name || "";
      if (workoutName && !(day?.workout_title || "").trim()) {
        next = setDayWorkoutTitle(next, dayNumber, workoutName);
      }
      setDraft(next);
      setPlacementNotice(
        `Added "${workoutName || "Workout"}" to Day ${dayNumber} as a workout group — click it to expand and tweak individual blocks.`,
      );
    }
    setSelection(null);
  }

  function handleDropComponent(dayNumber, payload, at, groupOverride) {
    if (!payload?.tab || !payload?.item) return;
    placeLibraryItem(dayNumber, payload.tab, payload.item, at, groupOverride);
  }

  function handleDayClick(dayNumber) {
    if (!selection) return;
    placeLibraryItem(dayNumber, selection.tab, selection.item);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await save();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish() {
    if (!canPublish) return;
    setPublishing(true);
    setError(null);
    setPublishResult(null);
    try {
      // Save-then-publish: any drag flips isSaved false; don't require a
      // separate Save click before Publish.
      let publishDraftId = draftId;
      let publishVersion = version;
      if (!isSaved || !publishDraftId) {
        const saved = await save();
        publishDraftId = saved?.draft_id;
        publishVersion = saved?.version;
      }
      if (!publishDraftId || publishVersion == null) {
        throw new Error("Save failed before publish");
      }
      const result = await publishProgramDraft({
        organizationId,
        draftId: publishDraftId,
        expectedVersion: publishVersion,
      });
      setPublishResult(result);
    } catch (e) {
      setError(e);
    } finally {
      setPublishing(false);
    }
  }

  const activeError = error || draftError;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <input
          value={draft.name || ""}
          onChange={(e) => setDraft(setDraftName(draft, e.target.value))}
          placeholder="Draft name"
          style={{ ...fieldInputStyle, flex: 1, minWidth: 200 }}
        />
        <select
          value={sourceProgramId || ""}
          onChange={(e) => setSourceProgramId(Number(e.target.value) || null)}
          style={{ ...fieldInputStyle, width: 220 }}
        >
          <option value="">All sources</option>
          {importedPrograms.map((p) => (
            <option key={p.program_id} value={p.program_id}>
              {p.name || `Program ${p.program_id}`}
            </option>
          ))}
        </select>
        <span style={{ fontSize: 12, color: isSaved ? C.sub : C.muted }}>
          {draftLoading ? "Loading…" : isSaved ? "Saved" : "Unsaved"}
          {summary.weekCount
            ? ` · ${summary.weekCount} week${summary.weekCount === 1 ? "" : "s"} · ${summary.dayCount} days`
            : ""}
          {summary.componentCount ? ` · ${summary.componentCount} components` : ""}
          {!hasComponents ? " · Add a component to publish" : ""}
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || draftLoading}
          style={{
            ...secondaryButtonStyle,
            opacity: saving ? 0.6 : 1,
          }}
        >
          {saving ? "Saving…" : "Save Draft"}
        </button>
        <button
          type="button"
          onClick={handlePublish}
          disabled={!canPublish}
          title={publishDisabledReason || "Save changes and publish"}
          style={{
            ...primaryButtonStyle,
            opacity: !canPublish ? 0.5 : 1,
            cursor: !canPublish ? "not-allowed" : "pointer",
          }}
        >
          {publishing ? "Publishing…" : "Publish"}
        </button>
      </div>

      {activeError && (
        <div style={{ fontSize: 12, color: "#b91c1c" }}>
          {activeError.message || String(activeError)}
        </div>
      )}
      {publishResult?.ok && (
        <div style={{ fontSize: 12, color: C.sub, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span>
            Published program #{publishResult.program_id}
            {publishResult.no_op ? " (already published)" : ""}
            {" · "}
            {publishResult.workout_count} workouts.
          </span>
          {onAssignProgram && (
            <button
              type="button"
              onClick={() => onAssignProgram(publishResult.program_id)}
              style={{
                padding: "4px 10px",
                border: "none",
                borderRadius: C.radiusSm,
                fontFamily: "inherit",
                fontSize: 12,
                fontWeight: 600,
                color: C.ink,
                background: C.lime,
                cursor: "pointer",
              }}
            >
              Assign to athletes →
            </button>
          )}
        </div>
      )}
      {placementNotice && (
        <div style={{ fontSize: 12, color: C.sub }}>{placementNotice}</div>
      )}

      <div style={{ display: "flex", gap: 12, alignItems: "stretch" }}>
        <ProgramComponentLibrary
          tab={tab}
          onTabChange={setTab}
          search={search}
          onSearchChange={setSearch}
          exercises={exercises}
          blocks={blocks}
          workouts={workouts}
          selectedKey={selectedKeyFor(selection)}
          loading={libraryLoading}
          onSelect={(item, tabId) => setSelection({ tab: tabId, item })}
          onInspect={(item, tabId) => setInspecting({ tab: tabId, item })}
          onDragStart={(e, item, tabId) => {
            e.dataTransfer.setData(
              "application/x-program-component",
              JSON.stringify({ tab: tabId, item }),
            );
            if (tabId === "exercises") {
              e.dataTransfer.setData("application/x-program-library-exercise", "1");
            }
            e.dataTransfer.effectAllowed = "copy";
          }}
        />
        <ProgramCalendar
          draft={draft}
          selectedLibraryItem={selection}
          dragOverDay={dragOverDay}
          insertAt={insertAt}
          onDragOverDay={(dayNumber, at) => {
            setDragOverDay(dayNumber);
            setInsertAt(at);
          }}
          onDropComponent={handleDropComponent}
          onMoveInstance={(instanceId, dayNumber, at, groupOverride) => {
            setDraft(moveComponent(draft, instanceId, dayNumber, at, groupOverride));
          }}
          onMoveInstances={(ids, dayNumber, at) => {
            setDraft(moveComponents(draft, ids, dayNumber, at));
          }}
          onRemoveInstance={(instanceId) => {
            setDraft(removeComponent(draft, instanceId));
          }}
          onRemoveInstances={(ids) => {
            setDraft(removeComponents(draft, ids));
          }}
          onTitleChange={(dayNumber, title) => {
            setDraft(setDayWorkoutTitle(draft, dayNumber, title));
          }}
          onDayClick={handleDayClick}
          onUpdateComponentName={(instanceId, name) => {
            setDraft(updateComponentName(draft, instanceId, name));
          }}
          onUpdateComponentItem={(instanceId, itemIndex, patch) => {
            const clean = {};
            if (typeof patch.sets === "number" && Number.isFinite(patch.sets)) {
              clean.sets = patch.sets;
            }
            if (typeof patch.reps === "number" && Number.isFinite(patch.reps)) {
              clean.reps = patch.reps;
            }
            if (
              typeof patch.durationSeconds === "number" &&
              Number.isFinite(patch.durationSeconds)
            ) {
              clean.durationSeconds = patch.durationSeconds;
            }
            if (
              typeof patch.restSeconds === "number" &&
              Number.isFinite(patch.restSeconds)
            ) {
              clean.restSeconds = patch.restSeconds;
            }
            // Notes are intentionally independent of the numeric dose fields:
            // an empty string removes an existing note in calendarDraftModel.
            if (Object.prototype.hasOwnProperty.call(patch, "note")) {
              clean.note = patch.note;
            }
            if (!Object.keys(clean).length) return;
            setDraft(updateComponentItem(draft, instanceId, itemIndex, clean));
          }}
          onReorderComponentItems={(instanceId, orderedIndices) => {
            setDraft(reorderComponentItems(draft, instanceId, orderedIndices));
          }}
          onExtractItem={(instanceId, itemIndex, dayNumber, at, groupOverride) => {
            try {
              setDraft(
                extractItemToDay(draft, instanceId, itemIndex, dayNumber, at, groupOverride),
              );
            } catch (e) {
              console.warn(e);
            }
          }}
          onMoveItemToComponent={(fromInstanceId, itemIndex, toInstanceId, insertItemAt) => {
            try {
              setDraft(
                moveItemToComponent(draft, fromInstanceId, itemIndex, toInstanceId, insertItemAt),
              );
            } catch (e) {
              console.warn(e);
            }
          }}
          onAddExerciseToComponent={(instanceId, exercise, insertItemAt) => {
            try {
              setDraft(addExerciseToComponent(draft, instanceId, exercise, insertItemAt));
            } catch (e) {
              console.warn(e);
            }
          }}
          onAbsorbComponent={(sourceInstanceId, targetInstanceId, insertItemAt) => {
            try {
              setDraft(
                absorbComponentIntoComponent(
                  draft,
                  sourceInstanceId,
                  targetInstanceId,
                  insertItemAt,
                ),
              );
            } catch (e) {
              console.warn(e);
            }
          }}
          onRemoveComponentItem={(instanceId, itemIndex) => {
            try {
              setDraft(removeComponentItem(draft, instanceId, itemIndex));
            } catch (e) {
              console.warn(e);
            }
          }}
          onAddWeek={() => {
            try {
              setDraft(addWeek(draft));
            } catch (e) {
              console.warn(e);
            }
          }}
          onDuplicateWeek={(weekNumber) => {
            try {
              setDraft(duplicateWeek(draft, weekNumber));
            } catch (e) {
              console.warn(e);
            }
          }}
          onRemoveWeek={(weekNumber) => {
            try {
              setDraft(removeWeek(draft, weekNumber));
            } catch (e) {
              console.warn(e);
            }
          }}
        />
      </div>

      <LibraryDetailModal
        item={inspecting?.item || null}
        tab={inspecting?.tab || null}
        onClose={() => setInspecting(null)}
      />
    </div>
  );
}
