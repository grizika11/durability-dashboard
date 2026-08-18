import { useEffect, useMemo, useRef, useState } from "react";
import { C, sc, sf } from "../../../lib/theme";
import {
  importedProgramToBuilderModel,
  formatPrescription,
  COMPONENT_LABEL,
} from "./programModel";

// Renders a program loaded from the database (get_imported_program).
// In-memory reorder/remove remains for local exploration; edit persistence is out of scope.
export default function ProgramImportView({ program }) {
  const initial = useMemo(
    () => (program ? importedProgramToBuilderModel(program) : null),
    [program],
  );
  const [model, setModel] = useState(initial);
  const dragRef = useRef(null);
  const [draggingId, setDraggingId] = useState(null);
  const [overId, setOverId] = useState(null);

  useEffect(() => {
    setModel(initial);
  }, [initial]);

  if (!program || !model) {
    return (
      <div style={{ padding: "24px 8px", color: C.muted, fontSize: 13 }}>
        Select an imported program to view its workouts and prescriptions.
      </div>
    );
  }

  const updateWorkout = (workoutId, fn) =>
    setModel((prev) => ({
      ...prev,
      days: prev.days.map((day) => ({
        ...day,
        workouts: day.workouts.map((w) => (w.id === workoutId ? { ...w, exercises: fn(w.exercises) } : w)),
      })),
    }));

  const reorderExercise = (workoutId, fromId, toId) => {
    if (fromId === toId) return;
    updateWorkout(workoutId, (list) => {
      const next = [...list];
      const from = next.findIndex((e) => e.id === fromId);
      const to = next.findIndex((e) => e.id === toId);
      if (from === -1 || to === -1) return list;
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const removeExercise = (workoutId, exId) =>
    updateWorkout(workoutId, (list) => list.filter((e) => e.id !== exId));

  const dragApi = {
    draggingId,
    overId,
    onDragStart: (exId, workoutId) => {
      dragRef.current = { exId, workoutId };
      setDraggingId(exId);
    },
    onDragEnd: () => {
      dragRef.current = null;
      setDraggingId(null);
      setOverId(null);
    },
    onDragOverRow: (exId, workoutId) => {
      const d = dragRef.current;
      if (d && d.workoutId === workoutId) setOverId(exId);
    },
    onDropRow: (exId, workoutId) => {
      const d = dragRef.current;
      if (d && d.workoutId === workoutId) reorderExercise(workoutId, d.exId, exId);
      dragRef.current = null;
      setDraggingId(null);
      setOverId(null);
    },
  };

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ background: C.surface, borderRadius: C.radius, border: `1px solid ${C.border}`, padding: "20px 24px", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: ".05em", textTransform: "uppercase", color: C.ink, background: C.lime, borderRadius: 5, padding: "3px 8px" }}>
            Imported program
          </span>
          {model.manifest && (
            <span style={{ fontSize: 12, color: C.muted }}>
              {model.manifest.canonical_workout_count} workouts · {model.manifest.canonical_prescription_count} exercises
            </span>
          )}
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 800, color: C.ink, margin: 0 }}>{model.name}</h2>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: C.sub }}>
          Loaded from the database. Drag <b style={{ color: C.sub }}>⠿</b> to explore reorder locally — changes are not saved.
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {model.days.map((day) => (
          <DaySection key={day.id} day={day} dragApi={dragApi} onRemove={removeExercise} />
        ))}
      </div>
    </div>
  );
}

function DaySection({ day, dragApi, onRemove }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 11, fontWeight: 800, color: C.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>Day {day.dayNumber}</span>
        {day.dayType !== "training" && (
          <span style={{ fontSize: 10, color: C.sub, background: C.bg, borderRadius: 5, padding: "2px 7px" }}>{day.dayType}</span>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {day.workouts.map((w) => (
          <WorkoutCard key={w.id} workout={w} dragApi={dragApi} onRemove={onRemove} />
        ))}
      </div>
    </div>
  );
}

function WorkoutCard({ workout, dragApi, onRemove }) {
  return (
    <div style={{ background: C.surface, borderRadius: C.radius, border: `1px solid ${C.border}`, overflow: "hidden" }}>
      <div style={{ padding: "14px 20px", borderBottom: `1px solid ${C.border}` }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>{workout.title}</div>
        {workout.warmup && (
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>Warm-up · {workout.warmup.split("\n").filter(Boolean).length} movements</div>
        )}
        {workout.cooldown && (
          <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Cool-down · {workout.cooldown.split("\n").filter(Boolean).length} movements</div>
        )}
      </div>
      <div style={{ padding: "8px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
        {workout.exercises.length === 0 && <div style={{ fontSize: 12, color: C.muted, padding: "10px 8px" }}>No exercises.</div>}
        {workout.exercises.map((ex, i) => {
          const prevGroup = workout.exercises[i - 1]?.groupId;
          const groupStart = ex.grouped && ex.groupId !== prevGroup;
          return (
            <ExerciseRow
              key={ex.id}
              exercise={ex}
              workoutId={workout.id}
              groupStart={groupStart}
              dragApi={dragApi}
              onRemove={onRemove}
            />
          );
        })}
      </div>
    </div>
  );
}

function ExerciseRow({ exercise, workoutId, groupStart, dragApi, onRemove }) {
  const f = formatPrescription(exercise.prescription);
  const groupLabel = COMPONENT_LABEL[exercise.componentType];
  const isDragging = dragApi.draggingId === exercise.id;
  const isOver = dragApi.overId === exercise.id;
  const [hover, setHover] = useState(false);

  return (
    <div>
      {groupStart && groupLabel && (
        <div style={{ fontSize: 9, fontWeight: 800, color: C.limeDim, textTransform: "uppercase", letterSpacing: ".06em", padding: "6px 8px 2px" }}>
          {groupLabel}
        </div>
      )}
      <div
        draggable
        onDragStart={() => dragApi.onDragStart(exercise.id, workoutId)}
        onDragEnd={dragApi.onDragEnd}
        onDragOver={(e) => {
          e.preventDefault();
          dragApi.onDragOverRow(exercise.id, workoutId);
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragApi.onDropRow(exercise.id, workoutId);
        }}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 10px",
          borderRadius: C.radiusSm,
          borderLeft: exercise.grouped ? `2px solid ${C.limeXl}` : "2px solid transparent",
          borderTop: isOver ? `2px solid ${C.limeDim}` : "2px solid transparent",
          background: C.bg,
          opacity: isDragging ? 0.4 : 1,
          cursor: "grab",
          transition: "opacity .1s",
        }}
      >
        <span style={{ color: C.muted, fontSize: 14, cursor: "grab", flexShrink: 0, userSelect: "none" }}>⠿</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{exercise.name}</span>
            {f.parseStatus !== "parsed" && (
              <span style={{ fontSize: 9, fontWeight: 700, color: sc(45), background: sf(45), borderRadius: 4, padding: "1px 6px" }}>{f.parseStatus}</span>
            )}
          </div>
          {f.cue && <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{f.cue}</div>}
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          {f.primary && (
            <span style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>
              {f.primary}
              {f.side && <span style={{ fontSize: 11, color: C.sub, fontWeight: 600 }}> {f.side}</span>}
            </span>
          )}
          {f.meta.length > 0 && <div style={{ fontSize: 10, color: C.muted, marginTop: 2, maxWidth: 240 }}>{f.meta.join(" · ")}</div>}
        </div>
        <button
          onClick={() => onRemove(workoutId, exercise.id)}
          title="Remove exercise (local only)"
          style={{
            flexShrink: 0,
            width: 22,
            height: 22,
            borderRadius: 6,
            border: "none",
            cursor: "pointer",
            background: hover ? sf(20) : "transparent",
            color: hover ? sc(20) : C.muted,
            fontSize: 14,
            lineHeight: 1,
            fontFamily: "inherit",
            opacity: hover ? 1 : 0,
            transition: "opacity .1s",
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
