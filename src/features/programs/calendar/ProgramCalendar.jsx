import { useMemo, useRef, useState } from "react";
import { C } from "../../../lib/theme";
import ComponentDetailModal from "./ComponentDetailModal";

function typeColor(componentType) {
  if (componentType === "warmup" || componentType === "cooldown") return C.typeBlock;
  if (componentType === "circuit" || componentType === "linked_set") return C.typeBlock;
  return C.typeExercise;
}

function typeBadge(componentType) {
  if (componentType === "warmup" || componentType === "cooldown") return "BL";
  if (componentType === "circuit" || componentType === "linked_set") return "BL";
  return "EX";
}

function pillMeta(instance) {
  const items = instance.items || [];
  if (items.length > 1) return `${items.length} exercises`;
  const rx = items[0]?.prescription;
  if (!rx) return "1 exercise";
  const sets = rx.sets ?? "?";
  const rest = rx.rest?.seconds;
  if (rx.target?.kind === "reps" && rx.target.value != null) {
    return `${sets}×${rx.target.value}${rest != null ? ` · ${rest}s` : ""}`;
  }
  if (rx.target?.kind === "duration" && rx.target.value != null) {
    return `${sets}×${rx.target.value}s${rest != null ? ` · ${rest}s rest` : ""}`;
  }
  return `${sets} sets`;
}

/** Compute 0-based insert index from pointer Y over a day's pill list. */
export function computeInsertAt(listEl, clientY, count) {
  if (!listEl || count <= 0) return 0;
  const pills = listEl.querySelectorAll("[data-pill-index]");
  for (let i = 0; i < pills.length; i += 1) {
    const rect = pills[i].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return i;
  }
  return count;
}

function InsertionLine() {
  return (
    <div
      style={{
        height: 2,
        margin: "2px 0",
        borderRadius: 1,
        background: C.limeDim,
      }}
    />
  );
}

function ComponentPill({ instance, index, onRemove, onDragInstance, onOpen }) {
  const [hover, setHover] = useState(false);
  const dragged = useRef(false);
  const color = typeColor(instance.component_type);

  return (
    <div
      data-pill-index={index}
      draggable
      onDragStart={(e) => {
        dragged.current = true;
        e.currentTarget.style.cursor = "grabbing";
        onDragInstance?.(e, instance);
      }}
      onDragEnd={(e) => {
        e.currentTarget.style.cursor = "grab";
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      onClick={() => {
        if (dragged.current) return;
        onOpen?.(instance.instance_id);
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "stretch",
        gap: 0,
        borderRadius: 8,
        border: `1px solid ${C.border}`,
        background: C.surface,
        overflow: "hidden",
        marginBottom: 6,
        cursor: "grab",
      }}
    >
      <div style={{ width: 4, background: color, flexShrink: 0 }} />
      <span
        aria-hidden="true"
        style={{
          background: C.bg,
          color: C.muted,
          padding: "6px 4px",
          fontSize: 10,
          display: "flex",
          alignItems: "center",
        }}
      >
        ::
      </span>
      <div style={{ flex: 1, padding: "6px 8px", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              color,
              border: `1px solid ${color}`,
              borderRadius: 3,
              padding: "0 4px",
            }}
          >
            {typeBadge(instance.component_type)}
          </span>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: C.ink,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {instance.name || "Component"}
          </span>
        </div>
        <div style={{ fontSize: 10, color: C.sub }}>{pillMeta(instance)}</div>
      </div>
      {hover && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.(instance.instance_id);
          }}
          style={{
            border: "none",
            background: "transparent",
            color: C.muted,
            cursor: "pointer",
            fontFamily: "inherit",
            fontSize: 14,
            padding: "0 8px",
          }}
          title="Remove"
        >
          ×
        </button>
      )}
    </div>
  );
}

/**
 * Seven-column week grid with drop zones and insert-at-position.
 */
export default function ProgramCalendar({
  draft,
  selectedLibraryItem = null,
  dragOverDay = null,
  insertAt = null,
  onDragOverDay,
  onDropComponent,
  onMoveInstance,
  onRemoveInstance,
  onTitleChange,
  onDayClick,
  onUpdateComponentName,
  onUpdateComponentItem,
  onReorderComponentItems,
}) {
  const listRefs = useRef({});
  const [openInstanceId, setOpenInstanceId] = useState(null);

  const openInstance = useMemo(() => {
    if (!openInstanceId) return null;
    for (const day of draft?.days || []) {
      const found = (day.component_instances || []).find(
        (inst) => inst.instance_id === openInstanceId,
      );
      if (found) return found;
    }
    return null;
  }, [draft, openInstanceId]);

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: C.radius,
        overflow: "hidden",
        position: "relative",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
          gap: 0,
          flex: 1,
          minHeight: 480,
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        {(draft?.days || []).map((day) => {
          const items = day.component_instances || [];
          const isOver = dragOverDay === day.day_number;
          const dayInsertAt = isOver && insertAt != null ? insertAt : null;
          const isTarget = !!selectedLibraryItem;
          return (
            <div
              key={day.day_number}
              style={{
                display: "flex",
                flexDirection: "column",
                borderRight: day.day_number < 7 ? `1px solid ${C.border}` : "none",
                background: isOver ? `${C.lime}33` : C.bg,
                minWidth: 0,
              }}
              onDragOver={(e) => {
                e.preventDefault();
                const listEl = listRefs.current[day.day_number];
                const nextInsert = computeInsertAt(listEl, e.clientY, items.length);
                onDragOverDay?.(day.day_number, nextInsert);
                e.dataTransfer.dropEffect = e.dataTransfer.types.includes(
                  "application/x-program-instance",
                )
                  ? "move"
                  : "copy";
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  onDragOverDay?.(null, null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const listEl = listRefs.current[day.day_number];
                const at = computeInsertAt(listEl, e.clientY, items.length);
                onDragOverDay?.(null, null);
                const libraryRaw = e.dataTransfer.getData("application/x-program-component");
                const instanceRaw = e.dataTransfer.getData("application/x-program-instance");
                if (libraryRaw) {
                  try {
                    onDropComponent?.(day.day_number, JSON.parse(libraryRaw), at);
                  } catch {
                    /* ignore */
                  }
                  return;
                }
                if (instanceRaw) {
                  try {
                    const { instance_id } = JSON.parse(instanceRaw);
                    onMoveInstance?.(instance_id, day.day_number, at);
                  } catch {
                    /* ignore */
                  }
                }
              }}
            >
              <div
                style={{
                  padding: "10px 8px 8px",
                  borderBottom: `1px solid ${C.border}`,
                  background: C.surface,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.6,
                    color: C.muted,
                    marginBottom: 2,
                    textTransform: "uppercase",
                  }}
                >
                  Day {day.day_number}
                </div>
                <div
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    letterSpacing: 0.5,
                    color: C.muted,
                    marginBottom: 4,
                    textTransform: "uppercase",
                  }}
                >
                  Workout name
                </div>
                <input
                  value={day.workout_title ?? ""}
                  onChange={(e) => onTitleChange?.(day.day_number, e.target.value)}
                  placeholder={
                    items.length ? "Name this workout (optional)" : "Rest / empty"
                  }
                  disabled={!items.length}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    padding: "4px 6px",
                    fontFamily: "inherit",
                    fontSize: 11,
                    color: C.ink,
                    background: items.length ? C.surface : C.bg,
                  }}
                />
                {items.length > 0 && !(day.workout_title || "").trim() && (
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>
                    Defaults to "Day {day.day_number}"
                  </div>
                )}
              </div>

              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (selectedLibraryItem) onDayClick?.(day.day_number);
                }}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && selectedLibraryItem) {
                    e.preventDefault();
                    onDayClick?.(day.day_number);
                  }
                }}
                style={{
                  flex: 1,
                  border: "none",
                  background: "transparent",
                  padding: 8,
                  textAlign: "left",
                  cursor: isTarget ? "pointer" : "default",
                  fontFamily: "inherit",
                  minHeight: 160,
                }}
              >
                <div
                  ref={(el) => {
                    listRefs.current[day.day_number] = el;
                  }}
                >
                  {items.length === 0 && (
                    <div
                      style={{
                        border: `1px dashed ${isOver || isTarget ? C.limeDim : C.border}`,
                        borderRadius: 8,
                        padding: 12,
                        textAlign: "center",
                        color: C.muted,
                        fontSize: 11,
                        minHeight: 72,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {isOver ? "Drop here" : "Drop components"}
                    </div>
                  )}
                  {items.map((inst, index) => (
                    <div key={inst.instance_id}>
                      {dayInsertAt === index && <InsertionLine />}
                      <ComponentPill
                        instance={inst}
                        index={index}
                        onRemove={onRemoveInstance}
                        onOpen={setOpenInstanceId}
                        onDragInstance={(e, instance) => {
                          e.dataTransfer.setData(
                            "application/x-program-instance",
                            JSON.stringify({ instance_id: instance.instance_id }),
                          );
                          e.dataTransfer.effectAllowed = "move";
                        }}
                      />
                    </div>
                  ))}
                  {dayInsertAt === items.length && items.length > 0 && <InsertionLine />}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: "flex",
          gap: 16,
          padding: "10px 14px",
          fontSize: 11,
          color: C.sub,
          alignItems: "center",
        }}
      >
        <span style={{ fontWeight: 600, color: C.ink }}>Legend</span>
        <span>
          <span style={{ color: C.typeExercise, fontWeight: 700 }}>EX</span> Exercise
        </span>
        <span>
          <span style={{ color: C.typeBlock, fontWeight: 700 }}>BL</span> Block
        </span>
        <span>
          <span style={{ color: C.typeWorkout, fontWeight: 700 }}>WK</span> Workout
        </span>
      </div>

      <ComponentDetailModal
        instance={openInstance}
        onClose={() => setOpenInstanceId(null)}
        onRename={(name) => {
          if (openInstanceId) onUpdateComponentName?.(openInstanceId, name);
        }}
        onUpdateItem={(itemIndex, patch) => {
          if (openInstanceId) onUpdateComponentItem?.(openInstanceId, itemIndex, patch);
        }}
        onReorderItems={(orderedIndices) => {
          if (openInstanceId) onReorderComponentItems?.(openInstanceId, orderedIndices);
        }}
      />
    </div>
  );
}
