import { useEffect, useRef, useState } from "react";
import { C } from "../../../lib/theme";
import { secondaryButtonStyle } from "../programStyles";
import { formatPrescriptionSummary } from "./calendarDraftModel";

function useIsNarrow(breakpoint = 720) {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(`(max-width: ${breakpoint}px)`).matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const onChange = () => setNarrow(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [breakpoint]);
  return narrow;
}

function humanizeType(componentType) {
  if (!componentType) return null;
  return componentType.replace(/_/g, " ");
}

function renderPrescriptionSummary(summary) {
  if (!summary) return null;

  if (summary.includes(" | ")) {
    const parts = summary.split(" | ");
    const dose = parts[0];
    const cues = parts.slice(1).join(" · ");
    return (
      <>
        <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>{dose}</div>
        {cues && (
          <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{cues}</div>
        )}
      </>
    );
  }

  return (
    <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>{summary}</div>
  );
}

function ExerciseRow({ item, index, isLast }) {
  const summary = formatPrescriptionSummary(item.prescription);
  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        padding: "8px 0",
        borderBottom: isLast ? "none" : `1px solid ${C.border}`,
      }}
    >
      <span
        style={{
          fontSize: 11,
          color: C.muted,
          width: 18,
          flexShrink: 0,
          textAlign: "right",
          paddingTop: 2,
        }}
      >
        {index}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>
          {item.movement_name || `Movement #${item.movement_id}`}
        </div>
        {renderPrescriptionSummary(summary)}
      </div>
    </div>
  );
}

function BlockSection({ name, componentType, description, items }) {
  const itemList = items || [];

  return (
    <div
      style={{
        background: C.bg,
        border: `1px solid ${C.border}`,
        borderLeft: `4px solid ${C.typeBlock}`,
        borderRadius: C.radiusSm,
        padding: 12,
        marginBottom: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: description || itemList.length ? 8 : 0 }}>
        <span style={{ fontSize: 13, fontWeight: 650, color: C.ink }}>{name}</span>
        {componentType && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: 0.3,
              color: C.typeBlock,
              textTransform: "uppercase",
              border: `1px solid ${C.typeBlock}`,
              borderRadius: 4,
              padding: "1px 5px",
            }}
          >
            {humanizeType(componentType)}
          </span>
        )}
      </div>
      {description && (
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            padding: 10,
            fontSize: 12,
            color: C.sub,
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            marginBottom: itemList.length ? 8 : 0,
          }}
        >
          {description}
        </div>
      )}
      {itemList.map((item, i) => (
        <ExerciseRow
          key={`${item.movement_id}-${i}`}
          item={item}
          index={i + 1}
          isLast={i === itemList.length - 1}
        />
      ))}
      {!itemList.length && !description && (
        <div style={{ fontSize: 12, color: C.muted }}>No exercises recorded.</div>
      )}
    </div>
  );
}

function countExercises(items) {
  return (items || []).length;
}

function countWorkoutExercises(blocks) {
  return (blocks || []).reduce((sum, block) => sum + countExercises(block.items), 0);
}

function buildCountsLine(item, isWorkout) {
  if (isWorkout) {
    const blocks = item.blocks || [];
    const blockCount = blocks.length;
    const exerciseCount = countWorkoutExercises(blocks);
    return `${blockCount} block${blockCount !== 1 ? "s" : ""} · ${exerciseCount} exercise${exerciseCount !== 1 ? "s" : ""}`;
  }
  const exerciseCount = countExercises(item.items);
  const typeText = humanizeType(item.component_type);
  if (typeText) {
    return `${typeText} · ${exerciseCount} exercise${exerciseCount !== 1 ? "s" : ""}`;
  }
  return `${exerciseCount} exercise${exerciseCount !== 1 ? "s" : ""}`;
}

/**
 * Read-only inspector for a library card (block or workout). Placement and
 * editing stay in the calendar — this only answers "what is in this?".
 */
export default function LibraryDetailModal({ item, tab, onClose }) {
  const narrow = useIsNarrow();
  const panelRef = useRef(null);
  const previouslyFocused = useRef(null);

  useEffect(() => {
    if (!item) return undefined;
    previouslyFocused.current = document.activeElement;
    const focusable = panelRef.current?.querySelector(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus?.();

    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const prev = previouslyFocused.current;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [item, onClose]);

  if (!item) return null;

  const isWorkout = tab === "workouts";
  const title = isWorkout
    ? item.title || item.name || "Workout"
    : item.component_name || item.name || "Block";
  const sourceLine = isWorkout
    ? [
        item.program_name,
        item.day_index != null ? `Day ${item.day_index}` : null,
        item.source,
      ]
    : [
        item.source_program_name,
        item.source_workout_title,
        item.source_day != null ? `Day ${item.source_day}` : null,
        item.source,
      ];
  const sourceText = sourceLine.filter(Boolean).join(" · ");
  const countsLine = buildCountsLine(item, isWorkout);

  const panelStyle = narrow
    ? {
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        maxHeight: "80vh",
        borderTopLeftRadius: C.radius,
        borderTopRightRadius: C.radius,
        borderTop: `1px solid ${C.border}`,
        width: "100%",
      }
    : {
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width: "min(520px, calc(100vw - 32px))",
        maxHeight: "80vh",
        borderRadius: C.radius,
        border: `1px solid ${C.border}`,
      };

  return (
    <>
      <button
        type="button"
        aria-label="Close library item detail"
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          border: "none",
          background: "rgba(0,0,0,0.35)",
          cursor: "pointer",
          fontFamily: "inherit",
          padding: 0,
          zIndex: 40,
        }}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Library item details"
        style={{
          ...panelStyle,
          zIndex: 41,
          background: C.surface,
          boxShadow: "0 16px 48px rgba(0,0,0,0.18)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "14px 16px",
            borderBottom: `1px solid ${C.border}`,
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>{title}</div>
            {sourceText && (
              <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{sourceText}</div>
            )}
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{countsLine}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              ...secondaryButtonStyle,
              padding: "4px 10px",
              fontSize: 12,
              flexShrink: 0,
            }}
          >
            Close
          </button>
        </div>

        <div style={{ padding: 16, overflow: "auto", flex: 1 }}>
          {isWorkout ? (
            (item.blocks || []).length ? (
              (item.blocks || []).map((block, i) => (
                <BlockSection
                  key={`${block.movement_block_id}-${i}`}
                  name={block.name || "Block"}
                  componentType={block.component_type}
                  description={block.description}
                  items={block.items}
                />
              ))
            ) : (
              <div style={{ fontSize: 12, color: C.muted }}>No blocks recorded.</div>
            )
          ) : (
            <BlockSection
              name={title}
              componentType={item.component_type}
              description={item.description}
              items={item.items}
            />
          )}
        </div>
      </aside>
    </>
  );
}
