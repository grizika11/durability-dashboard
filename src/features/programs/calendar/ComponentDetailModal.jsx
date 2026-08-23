import { useEffect, useRef, useState } from "react";
import { C } from "../../../lib/theme";
import { fieldInputStyle, secondaryButtonStyle } from "../programStyles";
import { isEditablePrescription } from "./calendarDraftModel";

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

function originLabel(origin) {
  if (!origin?.kind) return "No source provenance";
  const parts = [`Origin: ${origin.kind}`];
  if (origin.movement_block_id != null) parts.push(`block #${origin.movement_block_id}`);
  if (origin.program_id != null) parts.push(`program #${origin.program_id}`);
  if (origin.program_workout_id != null) parts.push(`workout #${origin.program_workout_id}`);
  return parts.join(" · ");
}

function NumericField({ label, value, onChange, placeholder }) {
  const committedText = value == null ? "" : String(value);
  const [text, setText] = useState(committedText);

  useEffect(() => {
    setText(committedText);
  }, [committedText]);

  function restoreIfInvalid() {
    const numeric = Number(text);
    if (text === "" || !Number.isFinite(numeric) || numeric < 0) {
      setText(committedText);
    }
  }

  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 72 }}>
      <span style={{ fontSize: 11, color: C.sub, fontWeight: 600 }}>{label}</span>
      <input
        type="number"
        min={0}
        step={1}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          if (next === "") return;
          const numeric = Number(next);
          if (Number.isFinite(numeric) && numeric >= 0) onChange(numeric);
        }}
        onBlur={restoreIfInvalid}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        style={{ ...fieldInputStyle, padding: "6px 8px" }}
      />
    </label>
  );
}

/**
 * Buffered text field for coach notes. The model trims on save, so a
 * keystroke-committed controlled input would eat trailing spaces mid-word;
 * buffer locally and commit on blur or Enter instead.
 */
function NoteField({ value, onCommit }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => {
    setText(value ?? "");
  }, [value]);
  function commit() {
    if ((value ?? "") !== text) onCommit(text);
  }
  return (
    <label
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        marginTop: 10,
        width: "100%",
      }}
    >
      <span style={{ fontSize: 11, color: C.sub, fontWeight: 600 }}>Note</span>
      <input
        type="text"
        value={text}
        placeholder="Cue or note for the athlete (optional)"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
        style={{ ...fieldInputStyle, padding: "6px 8px" }}
      />
    </label>
  );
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

function computeInsertAt(listEl, clientY, count) {
  if (!listEl || count <= 0) return 0;
  const rows = listEl.querySelectorAll("[data-exercise-index]");
  for (let i = 0; i < rows.length; i += 1) {
    const rect = rows[i].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return i;
  }
  return count;
}

/**
 * Centred modal editor for a placed component's name + prescriptions.
 * Drag to reorder exercises; click fields to edit.
 */
export default function ComponentDetailModal({
  instance,
  onClose,
  onRename,
  onUpdateItem,
  onReorderItems,
}) {
  const narrow = useIsNarrow();
  const panelRef = useRef(null);
  const previouslyFocused = useRef(null);
  const onCloseRef = useRef(onClose);
  const listRef = useRef(null);
  const [dragFrom, setDragFrom] = useState(null);
  const [insertAt, setInsertAt] = useState(null);
  const instanceId = instance?.instance_id ?? null;

  onCloseRef.current = onClose;

  // Trap/restore focus only when the modal opens, closes, or switches
  // instances. `instance` is a new object on every name/rx keystroke, and
  // `onClose` is an inline lambda from the parent — depending on either
  // re-runs this effect and steals focus onto the first focusable (Close).
  useEffect(() => {
    if (!instanceId) return undefined;
    previouslyFocused.current = document.activeElement;
    const focusable = panelRef.current?.querySelector(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus?.();

    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current?.();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const prev = previouslyFocused.current;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [instanceId]);

  if (!instance) return null;

  const items = instance.items || [];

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

  function moveItem(from, to) {
    if (from === to || from == null || to == null) return;
    const order = items.map((_, i) => i);
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    onReorderItems?.(order);
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close component detail"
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
        aria-label="Component details"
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
            padding: "14px 16px",
            borderBottom: `1px solid ${C.border}`,
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>Component</div>
          <button
            type="button"
            onClick={onClose}
            style={{
              ...secondaryButtonStyle,
              padding: "4px 10px",
              fontSize: 12,
            }}
          >
            Close
          </button>
        </div>

        <div style={{ padding: 16, overflow: "auto", flex: 1 }}>
          <label style={{ display: "block", marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 650, color: C.sub, marginBottom: 4 }}>
              Name
            </div>
            <input
              aria-label="Component name"
              value={instance.name || ""}
              onChange={(e) => onRename?.(e.target.value)}
              style={fieldInputStyle}
            />
          </label>

          <div style={{ fontSize: 11, color: C.muted, marginBottom: 16 }}>
            {originLabel(instance.origin)}
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>
            Exercises
          </div>

          <div
            ref={listRef}
            onDragOver={(e) => {
              if (dragFrom == null) return;
              e.preventDefault();
              const at = computeInsertAt(listRef.current, e.clientY, items.length);
              setInsertAt(at);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom == null || insertAt == null) {
                setDragFrom(null);
                setInsertAt(null);
                return;
              }
              let to = insertAt;
              if (dragFrom < to) to -= 1;
              moveItem(dragFrom, to);
              setDragFrom(null);
              setInsertAt(null);
            }}
          >
            {items.map((item, index) => {
              const editable = isEditablePrescription(item.prescription);
              const rx = item.prescription || {};
              const kind = rx.target?.kind || "reps";
              return (
                <div key={`${item.movement_id}-${index}`}>
                  {dragFrom != null && insertAt === index && <InsertionLine />}
                  <div
                    data-exercise-index={index}
                    draggable={editable}
                    onDragStart={(e) => {
                      if (!editable) return;
                      setDragFrom(index);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(index));
                    }}
                    onDragEnd={() => {
                      setDragFrom(null);
                      setInsertAt(null);
                    }}
                    style={{
                      border: `1px solid ${C.border}`,
                      borderRadius: C.radiusSm,
                      padding: 12,
                      marginBottom: 10,
                      background: C.bg,
                      cursor: editable ? "grab" : "default",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{ color: C.muted, fontSize: 11, flexShrink: 0 }}
                      >
                        ::
                      </span>
                      <div style={{ flex: 1, fontSize: 13, fontWeight: 650, color: C.ink }}>
                        {item.movement_name || `Movement #${item.movement_id}`}
                      </div>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveItem(index, index - 1)}
                        title="Move up"
                        style={{
                          ...secondaryButtonStyle,
                          padding: "2px 8px",
                          fontSize: 11,
                          opacity: index === 0 ? 0.4 : 1,
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={index >= items.length - 1}
                        onClick={() => moveItem(index, index + 1)}
                        title="Move down"
                        style={{
                          ...secondaryButtonStyle,
                          padding: "2px 8px",
                          fontSize: 11,
                          opacity: index >= items.length - 1 ? 0.4 : 1,
                        }}
                      >
                        ↓
                      </button>
                    </div>
                    {editable ? (
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <NumericField
                          label="Sets"
                          value={rx.sets}
                          onChange={(sets) => onUpdateItem?.(index, { sets })}
                        />
                        {kind === "duration" ? (
                          <NumericField
                            label="Duration (s)"
                            value={rx.target?.value}
                            onChange={(durationSeconds) =>
                              onUpdateItem?.(index, { durationSeconds })
                            }
                          />
                        ) : (
                          <NumericField
                            label="Reps"
                            value={rx.target?.kind === "reps" ? rx.target.value : ""}
                            onChange={(reps) => onUpdateItem?.(index, { reps })}
                          />
                        )}
                        <NumericField
                          label="Rest (s)"
                          value={rx.rest?.seconds ?? null}
                          placeholder="0"
                          onChange={(restSeconds) =>
                            onUpdateItem?.(index, { restSeconds })
                          }
                        />
                      </div>
                    ) : (
                      <div>
                        <div
                          style={{
                            fontSize: 12,
                            color: C.ink,
                            fontFamily: "inherit",
                            marginBottom: 4,
                          }}
                        >
                          {rx.raw || "Complex prescription"}
                        </div>
                        <div style={{ fontSize: 11, color: C.muted }}>
                          Read-only — this prescription uses a nested or unsupported target
                          the editor cannot safely rewrite.
                        </div>
                      </div>
                    )}
                    <NoteField
                      value={item.prescription?.note ?? ""}
                      onCommit={(v) => onUpdateItem?.(index, { note: v })}
                    />
                  </div>
                </div>
              );
            })}
            {dragFrom != null && insertAt === items.length && <InsertionLine />}
          </div>
        </div>
      </aside>
    </>
  );
}
