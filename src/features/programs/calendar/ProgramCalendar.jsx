import { useEffect, useMemo, useRef, useState } from "react";
import { C } from "../../../lib/theme";
import ComponentDetailModal from "./ComponentDetailModal";
import {
  DAY_COUNT,
  dayInWeek,
  groupDayInstances,
  itemPrescriptionSummary,
  weekCount,
} from "./calendarDraftModel";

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
  const summary = itemPrescriptionSummary(items[0]);
  return summary || "1 exercise";
}

const PILL_EXERCISE_LINES = 3;
const GROUP_BLOCK_LINES = 4;

/** Exercise-name lines shown inside a multi-exercise pill. */
function pillExerciseLines(instance) {
  const items = instance.items || [];
  if (items.length <= 1) return { lines: [], more: 0 };
  const names = items
    .map((item) => item.movement_name)
    .filter(Boolean);
  return {
    lines: names.slice(0, PILL_EXERCISE_LINES),
    more: Math.max(0, names.length - PILL_EXERCISE_LINES),
  };
}

function groupMeta(instances) {
  const blockCount = instances.length;
  const exerciseCount = instances.reduce((n, inst) => n + (inst.items || []).length, 0);
  const blockLabel = blockCount === 1 ? "1 block" : `${blockCount} blocks`;
  const exerciseLabel = exerciseCount === 1 ? "1 exercise" : `${exerciseCount} exercises`;
  return `${blockLabel} · ${exerciseLabel}`;
}

function groupBlockLines(instances) {
  const names = (instances || []).map((inst) => inst.name || "Block");
  return {
    lines: names.slice(0, GROUP_BLOCK_LINES),
    more: Math.max(0, names.length - GROUP_BLOCK_LINES),
  };
}

function typesList(dataTransfer) {
  return Array.from(dataTransfer?.types || []);
}

function isMoveDrag(dataTransfer) {
  const types = typesList(dataTransfer);
  return (
    types.includes("application/x-program-instance") ||
    types.includes("application/x-program-group") ||
    types.includes("application/x-program-item")
  );
}

function isAbsorbableDrag(dataTransfer) {
  const types = typesList(dataTransfer);
  return (
    types.includes("application/x-program-item") ||
    types.includes("application/x-program-single") ||
    types.includes("application/x-program-library-exercise")
  );
}

/** Drops the expanded workout-group card should intercept. Foreign groups fall through. */
function isGroupZoneDrag(dataTransfer) {
  const types = typesList(dataTransfer);
  if (types.includes("application/x-program-group")) return false;
  return (
    types.includes("application/x-program-instance") ||
    types.includes("application/x-program-item") ||
    types.includes("application/x-program-component")
  );
}

function groupZoneDropEffect(dataTransfer) {
  const types = typesList(dataTransfer);
  if (
    types.includes("application/x-program-instance") ||
    types.includes("application/x-program-item")
  ) {
    return "move";
  }
  return "copy";
}

function isExpandableBlock(componentType) {
  return (
    componentType === "linked_set" ||
    componentType === "circuit" ||
    componentType === "warmup" ||
    componentType === "cooldown"
  );
}

/** Compute 0-based insert index from pointer Y over a day's pill list. */
export function computeInsertAt(listEl, clientY, count) {
  if (!listEl || count <= 0) return 0;
  const pills = listEl.querySelectorAll("[data-pill-index]");
  for (let i = 0; i < pills.length; i += 1) {
    const rect = pills[i].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) {
      const own = Number.parseInt(pills[i].dataset.pillIndex, 10);
      return Number.isNaN(own) ? i : own;
    }
  }
  return count;
}

/** Compute 0-based insert index from pointer Y over an expanded item list. */
function computeItemInsertAt(listEl, clientY, count) {
  if (!listEl || count <= 0) return 0;
  const rows = listEl.querySelectorAll("[data-item-index]");
  for (let i = 0; i < rows.length; i += 1) {
    const rect = rows[i].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) {
      const own = Number.parseInt(rows[i].dataset.itemIndex, 10);
      return Number.isNaN(own) ? i : own;
    }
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

function badgeStyle(color) {
  return {
    fontSize: 9,
    fontWeight: 700,
    color,
    border: `1px solid ${color}`,
    borderRadius: 3,
    padding: "0 4px",
  };
}

function ChevronIcon({ expanded }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
      style={{
        display: "block",
        transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
      }}
    >
      <path
        d="M3 1.5 L7.5 5 L3 8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function parseDragPayload(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function absorbDropEffect(dataTransfer) {
  const types = typesList(dataTransfer);
  if (
    types.includes("application/x-program-item") ||
    types.includes("application/x-program-single")
  ) {
    return "move";
  }
  return "copy";
}

function ComponentPill({
  instance,
  index,
  expanded = false,
  onToggleExpand,
  onRemove,
  onDragInstance,
  onOpen,
  onMoveItemToComponent,
  onAddExerciseToComponent,
  onAbsorbComponent,
  onRemoveComponentItem,
}) {
  const [hover, setHover] = useState(false);
  const [hoveredItem, setHoveredItem] = useState(null);
  const [absorbOver, setAbsorbOver] = useState(false);
  const [itemListOver, setItemListOver] = useState(false);
  const [itemInsertAt, setItemInsertAt] = useState(null);
  const itemListRef = useRef(null);
  const dragged = useRef(false);
  const color = typeColor(instance.component_type);
  const expandable = isExpandableBlock(instance.component_type);
  const items = instance.items || [];
  const showItems = expandable && expanded;
  const canRenameBlock =
    instance.component_type !== "single" || instance.origin?.kind !== "exercise";

  function handleAbsorbDragOver(e) {
    if (!isAbsorbableDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setAbsorbOver(true);
    e.dataTransfer.dropEffect = absorbDropEffect(e.dataTransfer);
  }

  function handleAbsorbDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) setAbsorbOver(false);
  }

  function handleAbsorbDrop(e) {
    if (!isAbsorbableDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setAbsorbOver(false);
    const itemPayload = parseDragPayload(e.dataTransfer.getData("application/x-program-item"));
    if (itemPayload) {
      onMoveItemToComponent?.(
        itemPayload.instance_id,
        itemPayload.item_index,
        instance.instance_id,
        null,
      );
      return;
    }
    const singlePayload = parseDragPayload(e.dataTransfer.getData("application/x-program-single"));
    if (singlePayload) {
      if (singlePayload.instance_id !== instance.instance_id) {
        onAbsorbComponent?.(singlePayload.instance_id, instance.instance_id, null);
      }
      return;
    }
    const libraryPayload = parseDragPayload(
      e.dataTransfer.getData("application/x-program-component"),
    );
    if (libraryPayload?.tab === "exercises" && libraryPayload.item) {
      onAddExerciseToComponent?.(instance.instance_id, libraryPayload.item, null);
    }
  }

  function handleItemListDragOver(e) {
    if (!isAbsorbableDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setItemListOver(true);
    const at = computeItemInsertAt(itemListRef.current, e.clientY, items.length);
    setItemInsertAt(at);
    e.dataTransfer.dropEffect = absorbDropEffect(e.dataTransfer);
  }

  function handleItemListDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setItemListOver(false);
      setItemInsertAt(null);
    }
  }

  function handleItemListDrop(e) {
    if (!isAbsorbableDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    const at = computeItemInsertAt(itemListRef.current, e.clientY, items.length);
    setItemListOver(false);
    setItemInsertAt(null);
    const itemPayload = parseDragPayload(e.dataTransfer.getData("application/x-program-item"));
    if (itemPayload) {
      onMoveItemToComponent?.(
        itemPayload.instance_id,
        itemPayload.item_index,
        instance.instance_id,
        at,
      );
      return;
    }
    const singlePayload = parseDragPayload(e.dataTransfer.getData("application/x-program-single"));
    if (singlePayload) {
      if (singlePayload.instance_id !== instance.instance_id) {
        onAbsorbComponent?.(singlePayload.instance_id, instance.instance_id, at);
      }
      return;
    }
    const libraryPayload = parseDragPayload(
      e.dataTransfer.getData("application/x-program-component"),
    );
    if (libraryPayload?.tab === "exercises" && libraryPayload.item) {
      onAddExerciseToComponent?.(instance.instance_id, libraryPayload.item, at);
    }
  }

  const header = (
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
        setAbsorbOver(false);
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      onClick={(e) => {
        // Day body places armed library items on click; a pill click must
        // only open the editor, never also place.
        e.stopPropagation();
        if (dragged.current) return;
        onOpen?.(instance.instance_id);
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onDragOver={handleAbsorbDragOver}
      onDragLeave={handleAbsorbDragLeave}
      onDrop={handleAbsorbDrop}
      style={{
        display: "flex",
        alignItems: "stretch",
        gap: 0,
        borderRadius: 8,
        border: `1px solid ${absorbOver ? C.limeDim : C.border}`,
        background: absorbOver ? `${C.lime}18` : C.surface,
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
      {expandable && (
        <button
          type="button"
          aria-label={showItems ? "Collapse block" : "Expand block"}
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand?.();
          }}
          onKeyDown={(e) => e.stopPropagation()}
          style={{
            border: "none",
            background: "transparent",
            color: hover ? C.limeDim : C.muted,
            cursor: "pointer",
            fontFamily: "inherit",
            padding: "0 6px",
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <ChevronIcon expanded={showItems} />
        </button>
      )}
      <div style={{ flex: 1, padding: "6px 8px", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
          <span style={badgeStyle(color)}>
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
        {!showItems && (() => {
          const { lines, more } = pillExerciseLines(instance);
          if (!lines.length) return null;
          return (
            <div style={{ marginTop: 3 }}>
              {lines.map((name, i) => (
                <div
                  key={`${name}-${i}`}
                  style={{
                    fontSize: 10,
                    color: C.sub,
                    lineHeight: 1.4,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {name}
                </div>
              ))}
              {more > 0 && (
                <div style={{ fontSize: 10, color: C.muted }}>+{more} more</div>
              )}
            </div>
          );
        })()}
      </div>
      {canRenameBlock && (
        <RenameButton
          name={instance.name}
          onClick={() => onOpen?.(instance.instance_id)}
        />
      )}
      {hover && <RemoveButton onClick={() => onRemove?.(instance.instance_id)} />}
    </div>
  );

  if (!showItems) return header;

  return (
    <div style={{ marginBottom: 6 }}>
      {header}
      <div
        ref={itemListRef}
        onClick={(e) => e.stopPropagation()}
        onDragOver={handleItemListDragOver}
        onDragLeave={handleItemListDragLeave}
        onDrop={handleItemListDrop}
        style={{
          marginLeft: 8,
          borderLeft: `2px solid ${C.typeBlock}`,
          paddingLeft: 6,
          background: itemListOver ? `${C.lime}22` : "transparent",
        }}
      >
        {items.map((item, itemIndex) => {
          const summary = itemPrescriptionSummary(item);
          const canRemoveItem = items.length > 1;
          return (
            <div key={`${item.movement_id}-${itemIndex}`}>
              {itemInsertAt === itemIndex && <InsertionLine />}
              <div
                data-item-index={itemIndex}
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  e.dataTransfer.setData(
                    "application/x-program-item",
                    JSON.stringify({
                      instance_id: instance.instance_id,
                      item_index: itemIndex,
                    }),
                  );
                  e.dataTransfer.effectAllowed = "move";
                }}
                onMouseEnter={() => setHoveredItem(itemIndex)}
                onMouseLeave={() => setHoveredItem(null)}
                style={{
                  display: "flex",
                  alignItems: "stretch",
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  padding: "4px 6px",
                  marginBottom: 4,
                  cursor: "grab",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: C.ink,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.movement_name || `Movement #${item.movement_id}`}
                  </div>
                  {summary && (
                    <div style={{ fontSize: 10, color: C.sub }}>{summary}</div>
                  )}
                </div>
                {canRemoveItem && hoveredItem === itemIndex && (
                  <RemoveButton
                    pad="0 4px"
                    onClick={() =>
                      onRemoveComponentItem?.(instance.instance_id, itemIndex)
                    }
                  />
                )}
              </div>
            </div>
          );
        })}
        {itemInsertAt === items.length && items.length > 0 && <InsertionLine />}
      </div>
    </div>
  );
}

/** Shared × button — red hover tint so a destructive click is unmistakable. */
function RemoveButton({ onClick, label = "Remove", pad = "0 8px" }) {
  const [hot, setHot] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      style={{
        border: "none",
        background: hot ? "#fee2e2" : "transparent",
        color: hot ? "#dc2626" : C.muted,
        cursor: "pointer",
        fontFamily: "inherit",
        fontSize: 14,
        fontWeight: hot ? 700 : 400,
        padding: pad,
        borderRadius: 5,
        flexShrink: 0,
        transition: "background 120ms ease, color 120ms ease",
      }}
      title={label}
    >
      ×
    </button>
  );
}

function RenameButton({ name, onClick }) {
  const [hot, setHot] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Rename block ${name || "Component"}`}
      title="Rename block"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      style={{
        border: "none",
        background: hot ? C.bg : "transparent",
        color: hot ? C.ink : C.muted,
        cursor: "pointer",
        padding: "0 7px",
        borderRadius: 5,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
      }}
    >
      <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3 11.7 2.5 14l2.3-.5 7.8-7.8-1.8-1.8L3 11.7Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="m9.9 4.8 1.8 1.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
      </svg>
    </button>
  );
}

function groupRemoveButton(onClick) {
  return <RemoveButton onClick={onClick} label="Remove workout group" />;
}

function WorkoutGroupCard({
  node,
  expanded,
  dayInsertAt,
  dayNumber,
  onToggle,
  onRemoveInstances,
  onRemoveInstance,
  onOpen,
  onDragInstance,
  expandedBlockIds,
  onToggleBlock,
  onMoveItemToComponent,
  onAddExerciseToComponent,
  onAbsorbComponent,
  onRemoveComponentItem,
  onMoveInstance,
  onExtractItem,
  onDropComponent,
  onDragOverDay,
}) {
  const [hover, setHover] = useState(false);
  const [listOver, setListOver] = useState(false);
  const [groupInsertAt, setGroupInsertAt] = useState(null);
  const dragged = useRef(false);
  const memberListRef = useRef(null);
  const instances = node.instances || [];
  const instanceIds = instances.map((inst) => inst.instance_id);
  const firstIndex = node.firstIndex;
  const lastIndex = firstIndex + instances.length - 1;
  const appendAt = lastIndex + 1;
  const color = C.typeWorkout;
  const { lines, more } = groupBlockLines(instances);
  const groupOverride = {
    group_id: node.group_id,
    group_label: node.label ?? null,
  };

  function clampGroupInsertAt(at) {
    const raw = at == null ? firstIndex : at;
    return Math.max(firstIndex, Math.min(raw, appendAt));
  }

  function handleMemberListDragOver(e) {
    if (!isGroupZoneDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setListOver(true);
    const at = clampGroupInsertAt(
      computeInsertAt(memberListRef.current, e.clientY, appendAt),
    );
    setGroupInsertAt(at);
    onDragOverDay?.(dayNumber, null);
    e.dataTransfer.dropEffect = groupZoneDropEffect(e.dataTransfer);
  }

  function handleMemberListDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setListOver(false);
      setGroupInsertAt(null);
    }
  }

  function handleMemberListDrop(e) {
    if (!isGroupZoneDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    const at = clampGroupInsertAt(
      computeInsertAt(memberListRef.current, e.clientY, appendAt),
    );
    setListOver(false);
    setGroupInsertAt(null);
    onDragOverDay?.(null, null);

    const libraryPayload = parseDragPayload(
      e.dataTransfer.getData("application/x-program-component"),
    );
    if (libraryPayload) {
      if (libraryPayload.tab === "exercises" || libraryPayload.tab === "blocks") {
        onDropComponent?.(dayNumber, libraryPayload, at, groupOverride);
      }
      return;
    }
    const instancePayload = parseDragPayload(
      e.dataTransfer.getData("application/x-program-instance"),
    );
    if (instancePayload?.instance_id) {
      onMoveInstance?.(instancePayload.instance_id, dayNumber, at, groupOverride);
      return;
    }
    const itemPayload = parseDragPayload(e.dataTransfer.getData("application/x-program-item"));
    if (itemPayload) {
      onExtractItem?.(
        itemPayload.instance_id,
        itemPayload.item_index,
        dayNumber,
        at,
        groupOverride,
      );
    }
  }

  function handleToggle(e) {
    e?.stopPropagation?.();
    if (dragged.current) return;
    onToggle?.();
  }

  function handleCardKeyDown(e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      handleToggle(e);
    }
  }

  function handleRemove(e) {
    e.stopPropagation();
    onRemoveInstances?.(instanceIds);
  }

  const chevron = (
    <button
      type="button"
      aria-label={expanded ? "Collapse workout group" : "Expand workout group"}
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        border: "none",
        background: "transparent",
        color: hover ? C.limeDim : C.muted,
        cursor: "pointer",
        fontFamily: "inherit",
        padding: "0 6px",
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
      }}
    >
      <ChevronIcon expanded={expanded} />
    </button>
  );

  const headerMain = (
    <div style={{ flex: 1, padding: "6px 8px", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
        <span style={badgeStyle(color)}>WK</span>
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
          {node.label || "Workout"}
        </span>
      </div>
      <div style={{ fontSize: 10, color: C.sub }}>{groupMeta(instances)}</div>
      {!expanded && lines.length > 0 && (
        <div style={{ marginTop: 3 }}>
          {lines.map((name, i) => (
            <div
              key={`${name}-${i}`}
              style={{
                fontSize: 10,
                color: C.sub,
                lineHeight: 1.4,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </div>
          ))}
          {more > 0 && (
            <div style={{ fontSize: 10, color: C.muted }}>+{more} more</div>
          )}
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{ marginBottom: 6 }}
      >
        <div
          role="button"
          tabIndex={0}
          aria-expanded="true"
          onClick={handleToggle}
          onKeyDown={handleCardKeyDown}
          style={{
            display: "flex",
            alignItems: "stretch",
            gap: 0,
            borderRadius: 8,
            border: `1px solid ${C.border}`,
            background: C.surface,
            overflow: "hidden",
            marginBottom: 6,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          <div style={{ width: 4, background: color, flexShrink: 0 }} />
          {chevron}
          {headerMain}
          {hover && groupRemoveButton(handleRemove)}
        </div>
        <div
          ref={memberListRef}
          onClick={(e) => e.stopPropagation()}
          onDragOver={handleMemberListDragOver}
          onDragLeave={handleMemberListDragLeave}
          onDrop={handleMemberListDrop}
          style={{
            marginLeft: 8,
            borderLeft: `2px solid ${C.typeWorkout}`,
            paddingLeft: 6,
            background: listOver ? `${C.lime}18` : "transparent",
          }}
        >
          {instances.map((inst, i) => {
            const slot = firstIndex + i;
            const showLine =
              groupInsertAt === slot ||
              (groupInsertAt == null && dayInsertAt === slot);
            return (
              <div key={inst.instance_id}>
                {showLine && <InsertionLine />}
                <ComponentPill
                  instance={inst}
                  index={firstIndex + i}
                  expanded={expandedBlockIds?.has(inst.instance_id)}
                  onToggleExpand={() => onToggleBlock?.(inst.instance_id)}
                  onRemove={onRemoveInstance}
                  onOpen={onOpen}
                  onDragInstance={onDragInstance}
                  onMoveItemToComponent={onMoveItemToComponent}
                  onAddExerciseToComponent={onAddExerciseToComponent}
                  onAbsorbComponent={onAbsorbComponent}
                  onRemoveComponentItem={onRemoveComponentItem}
                />
              </div>
            );
          })}
          {groupInsertAt === appendAt && instances.length > 0 && <InsertionLine />}
        </div>
      </div>
    );
  }

  return (
    <div
      data-pill-index={firstIndex}
      role="button"
      tabIndex={0}
      aria-expanded="false"
      draggable
      onDragStart={(e) => {
        dragged.current = true;
        e.currentTarget.style.cursor = "grabbing";
        e.dataTransfer.setData(
          "application/x-program-group",
          JSON.stringify({ instance_ids: instanceIds }),
        );
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={(e) => {
        e.currentTarget.style.cursor = "grab";
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      onClick={handleToggle}
      onKeyDown={handleCardKeyDown}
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
        fontFamily: "inherit",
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
      {headerMain}
      {chevron}
      {hover && groupRemoveButton(handleRemove)}
    </div>
  );
}

function weekToolbarButtonStyle(opts = {}) {
  return {
    fontSize: 11,
    padding: "2px 8px",
    border: `1px solid ${opts.border || C.border}`,
    borderRadius: 6,
    background: C.surface,
    color: opts.color || C.sub,
    cursor: "pointer",
    fontFamily: "inherit",
  };
}

function WeekToolbar({
  weekNumber,
  canRemove,
  hasComponents,
  onDuplicate,
  onRemove,
}) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef(null);
  const dayStart = (weekNumber - 1) * DAY_COUNT + 1;
  const dayEnd = weekNumber * DAY_COUNT;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function handleRemove() {
    if (!hasComponents || confirming) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      setConfirming(false);
      onRemove?.(weekNumber);
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    setConfirming(true);
    timerRef.current = setTimeout(() => {
      setConfirming(false);
      timerRef.current = null;
    }, 4000);
  }

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
        padding: "6px 8px",
        background: C.surface,
        borderBottom: `1px solid ${C.border}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>
          Week {weekNumber}
        </span>
        <span style={{ fontSize: 10, color: C.muted }}>
          Day {dayStart} – {dayEnd}
        </span>
      </div>
      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => onDuplicate?.(weekNumber)}
          style={weekToolbarButtonStyle()}
        >
          Duplicate
        </button>
        {canRemove && (
          <button
            type="button"
            onClick={handleRemove}
            style={weekToolbarButtonStyle(
              confirming ? { color: "#dc2626", border: "#dc2626" } : undefined,
            )}
          >
            {confirming ? "Remove week?" : "Remove"}
          </button>
        )}
      </div>
    </div>
  );
}

function AddWeekButton({ onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: "100%",
        boxSizing: "border-box",
        border: `1px dashed ${hover ? C.limeDim : C.border}`,
        borderRadius: 8,
        padding: "8px 0",
        background: "transparent",
        color: hover ? C.ink : C.sub,
        fontSize: 12,
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      + Add week
    </button>
  );
}

/**
 * Stacked week grids with drop zones and insert-at-position.
 */
export default function ProgramCalendar({
  draft,
  selectedLibraryItem = null,
  dragOverDay = null,
  insertAt = null,
  onDragOverDay,
  onDropComponent,
  onMoveInstance,
  onMoveInstances,
  onRemoveInstance,
  onRemoveInstances,
  onTitleChange,
  onDayClick,
  onUpdateComponentName,
  onUpdateComponentItem,
  onReorderComponentItems,
  onExtractItem,
  onMoveItemToComponent,
  onAddExerciseToComponent,
  onAbsorbComponent,
  onRemoveComponentItem,
  onAddWeek,
  onDuplicateWeek,
  onRemoveWeek,
}) {
  const listRefs = useRef({});
  const [openInstanceId, setOpenInstanceId] = useState(null);
  const [expandedGroupKeys, setExpandedGroupKeys] = useState(() => new Set());
  const [expandedBlockIds, setExpandedBlockIds] = useState(() => new Set());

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

  function toggleGroupKey(key) {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleBlockId(instanceId) {
    setExpandedBlockIds((prev) => {
      const next = new Set(prev);
      if (next.has(instanceId)) next.delete(instanceId);
      else next.add(instanceId);
      return next;
    });
  }

  function handleDragInstance(e, instance) {
    e.dataTransfer.setData(
      "application/x-program-instance",
      JSON.stringify({ instance_id: instance.instance_id }),
    );
    if ((instance.items || []).length === 1) {
      e.dataTransfer.setData(
        "application/x-program-single",
        JSON.stringify({ instance_id: instance.instance_id }),
      );
    }
    e.dataTransfer.effectAllowed = "move";
  }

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
          flex: 1,
          minHeight: 480,
          overflowY: "auto",
          overflowX: "hidden",
        }}
      >
        {Array.from({ length: weekCount(draft) }, (_, i) => i + 1).map((weekNumber) => {
          const weekDays = (draft?.days || []).slice(
            (weekNumber - 1) * DAY_COUNT,
            weekNumber * DAY_COUNT,
          );
          const weekHasComponents = weekDays.some(
            (day) => (day.component_instances || []).length > 0,
          );
          return (
            <div key={weekNumber}>
              <WeekToolbar
                weekNumber={weekNumber}
                canRemove={weekCount(draft) > 1}
                hasComponents={weekHasComponents}
                onDuplicate={onDuplicateWeek}
                onRemove={onRemoveWeek}
              />
              <div
                style={{
                  display: "grid",
                  // Days need enough width to read exercise names; scroll
                  // horizontally rather than squeezing seven unreadable columns.
                  gridTemplateColumns: "repeat(7, minmax(184px, 1fr))",
                  gap: 0,
                  overflowX: "auto",
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
        {weekDays.map((day) => {
          const items = day.component_instances || [];
          const nodes = groupDayInstances(items);
          const isOver = dragOverDay === day.day_number;
          const dayInsertAt = isOver && insertAt != null ? insertAt : null;
          const isTarget = !!selectedLibraryItem;
          return (
            <div
              key={day.day_number}
              style={{
                display: "flex",
                flexDirection: "column",
                borderRight: dayInWeek(day.day_number) < DAY_COUNT ? `1px solid ${C.border}` : "none",
                background: isOver ? `${C.lime}33` : C.bg,
                minWidth: 0,
              }}
              onDragOver={(e) => {
                e.preventDefault();
                const listEl = listRefs.current[day.day_number];
                const nextInsert = computeInsertAt(listEl, e.clientY, items.length);
                onDragOverDay?.(day.day_number, nextInsert);
                e.dataTransfer.dropEffect = isMoveDrag(e.dataTransfer) ? "move" : "copy";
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
                const groupRaw = e.dataTransfer.getData("application/x-program-group");
                const itemRaw = e.dataTransfer.getData("application/x-program-item");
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
                  return;
                }
                if (groupRaw) {
                  try {
                    const { instance_ids } = JSON.parse(groupRaw);
                    onMoveInstances?.(instance_ids, day.day_number, at);
                  } catch {
                    /* ignore */
                  }
                  return;
                }
                if (itemRaw) {
                  try {
                    const { instance_id, item_index } = JSON.parse(itemRaw);
                    onExtractItem?.(instance_id, item_index, day.day_number, at);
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
                  Day {dayInWeek(day.day_number)}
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
                  {nodes.map((node) => {
                    if (node.type === "group") {
                      return (
                        <div key={node.key}>
                          {dayInsertAt === node.firstIndex && <InsertionLine />}
                          <WorkoutGroupCard
                            node={node}
                            expanded={expandedGroupKeys.has(node.key)}
                            dayInsertAt={dayInsertAt}
                            dayNumber={day.day_number}
                            onToggle={() => toggleGroupKey(node.key)}
                            onRemoveInstances={onRemoveInstances}
                            onRemoveInstance={onRemoveInstance}
                            onOpen={setOpenInstanceId}
                            onDragInstance={handleDragInstance}
                            expandedBlockIds={expandedBlockIds}
                            onToggleBlock={toggleBlockId}
                            onMoveItemToComponent={onMoveItemToComponent}
                            onAddExerciseToComponent={onAddExerciseToComponent}
                            onAbsorbComponent={onAbsorbComponent}
                            onRemoveComponentItem={onRemoveComponentItem}
                            onMoveInstance={onMoveInstance}
                            onExtractItem={onExtractItem}
                            onDropComponent={onDropComponent}
                            onDragOverDay={onDragOverDay}
                          />
                        </div>
                      );
                    }
                    return (
                      <div key={node.instance.instance_id}>
                        {dayInsertAt === node.index && <InsertionLine />}
                        <ComponentPill
                          instance={node.instance}
                          index={node.index}
                          expanded={expandedBlockIds.has(node.instance.instance_id)}
                          onToggleExpand={() => toggleBlockId(node.instance.instance_id)}
                          onRemove={onRemoveInstance}
                          onOpen={setOpenInstanceId}
                          onDragInstance={handleDragInstance}
                          onMoveItemToComponent={onMoveItemToComponent}
                          onAddExerciseToComponent={onAddExerciseToComponent}
                          onAbsorbComponent={onAbsorbComponent}
                          onRemoveComponentItem={onRemoveComponentItem}
                        />
                      </div>
                    );
                  })}
                  {dayInsertAt === items.length && items.length > 0 && <InsertionLine />}
                </div>
              </div>
            </div>
          );
        })}
              </div>
            </div>
          );
        })}
        {weekCount(draft) < 12 && (
          <div style={{ padding: 8 }}>
            <AddWeekButton onClick={() => onAddWeek?.()} />
          </div>
        )}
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
