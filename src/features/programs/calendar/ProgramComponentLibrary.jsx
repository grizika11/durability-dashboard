import { useRef } from "react";
import { attachRoundedDragPreview } from "../../../lib/roundedDragPreview";
import { C } from "../../../lib/theme";

const TABS = [
  { id: "exercises", label: "Exercises", badge: "EX", color: C.typeExercise },
  { id: "blocks", label: "Blocks", badge: "BL", color: C.typeBlock },
  { id: "workouts", label: "Workouts", badge: "WK", color: C.typeWorkout },
];

function DragHandle() {
  const dots = [3, 8, 13].flatMap((y) => [3, 9].map((x) => ({ x, y })));
  return (
    <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
      {dots.map(({ x, y }) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="currentColor" />
      ))}
    </svg>
  );
}

function previewLines(item, tab) {
  if (tab === "exercises") return [];
  if (tab === "blocks") {
    const names = (item.items || []).map((i) => i.movement_name).filter(Boolean);
    return names;
  }
  const names = (item.blocks || []).map((b) => b.name).filter(Boolean);
  return names;
}

/**
 * Keep the backend's complete result set, but make a coach's intended match
 * usable: exact movement name, then names beginning with the query, then the
 * remaining substring matches. TrueCoach variants remain distinct records.
 */
export function rankExerciseMatches(exercises, search) {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  if (!query) return exercises;

  function rank(exercise) {
    const name = String(exercise?.name ?? "").trim().toLocaleLowerCase();
    if (name === query) return 0;
    if (name.startsWith(query)) return 1;
    return 2;
  }

  return [...exercises].sort((a, b) => {
    const rankDifference = rank(a) - rank(b);
    if (rankDifference !== 0) return rankDifference;
    const nameDifference = String(a?.name ?? "").localeCompare(String(b?.name ?? ""));
    if (nameDifference !== 0) return nameDifference;
    return Number(a?.movement_id ?? 0) - Number(b?.movement_id ?? 0);
  });
}

function InspectIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function LibraryCard({ item, tab, selected, onSelect, onDragStart, onInspect }) {
  const meta = TABS.find((t) => t.id === tab);
  const names = previewLines(item, tab);
  const shown = names.slice(0, 2);
  const more = Math.max(0, names.length - shown.length);
  const title =
    tab === "exercises"
      ? item.name
      : tab === "blocks"
        ? item.component_name || item.name
        : item.title || item.name;
  const dragged = useRef(false);

  return (
    // div+role, not <button>: the inspect control nests a real button inside.
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(e) => {
        dragged.current = true;
        e.currentTarget.style.cursor = "grabbing";
        attachRoundedDragPreview(e, { radius: C.radiusSm });
        onDragStart?.(e, item, tab);
      }}
      onDragEnd={(e) => {
        e.currentTarget.style.cursor = "grab";
        // Allow the next click after a real drag to be ignored.
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      onClick={() => {
        if (dragged.current) return;
        onSelect?.(item, tab);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.(item, tab);
        }
      }}
      style={{
        display: "flex",
        gap: 8,
        alignItems: "stretch",
        width: "100%",
        padding: 10,
        borderRadius: C.radiusSm,
        overflow: "hidden",
        border: `1px solid ${selected ? meta.color : C.border}`,
        background: selected ? `${meta.color}12` : C.surface,
        marginBottom: 8,
        cursor: "grab",
        fontFamily: "inherit",
        color: C.ink,
        textAlign: "left",
        boxSizing: "border-box",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          color: C.muted,
          display: "flex",
          alignItems: "center",
          padding: "2px 0",
          flexShrink: 0,
        }}
      >
        <DragHandle />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 0.4,
              color: meta.color,
              border: `1px solid ${meta.color}`,
              borderRadius: 4,
              padding: "1px 5px",
            }}
          >
            {meta.badge}
          </span>
          {(item.source === "built" || item.source === "imported") && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: 0.3,
                color: C.muted,
                textTransform: "uppercase",
              }}
            >
              {item.source}
            </span>
          )}
          <span style={{ fontSize: 13, fontWeight: 600 }}>{title}</span>
        </span>
        {shown.map((line) => (
          <span
            key={line}
            style={{ display: "block", fontSize: 11, color: C.sub, lineHeight: 1.35 }}
          >
            {line}
          </span>
        ))}
        {more > 0 && (
          <span style={{ display: "block", fontSize: 11, color: C.muted, marginTop: 2 }}>
            +{more} more
          </span>
        )}
      </span>
      {onInspect && (
        <button
          type="button"
          title={`View ${tab === "workouts" ? "workout" : "block"} contents`}
          aria-label={`View contents of ${title}`}
          onClick={(e) => {
            e.stopPropagation();
            onInspect(item, tab);
          }}
          style={{
            border: "none",
            background: "transparent",
            color: C.muted,
            cursor: "pointer",
            fontFamily: "inherit",
            padding: "2px 2px",
            alignSelf: "flex-start",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = C.ink;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = C.muted;
          }}
        >
          <InspectIcon />
        </button>
      )}
    </div>
  );
}

/**
 * Three-tier library sidebar: Exercises | Blocks | Workouts.
 */
export default function ProgramComponentLibrary({
  tab,
  onTabChange,
  search,
  onSearchChange,
  exercises = [],
  blocks = [],
  workouts = [],
  selectedKey = null,
  onSelect,
  onDragStart,
  onInspect,
  loading = false,
}) {
  const items =
    tab === "exercises"
      ? rankExerciseMatches(exercises, search)
      : tab === "blocks"
        ? blocks
        : workouts;

  return (
    <aside
      style={{
        width: 256,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: C.radius,
        overflow: "hidden",
        minHeight: 520,
      }}
    >
      <div style={{ display: "flex", borderBottom: `1px solid ${C.border}` }}>
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange?.(t.id)}
              style={{
                flex: 1,
                border: "none",
                borderBottom: active ? `2px solid ${t.color}` : "2px solid transparent",
                background: "transparent",
                padding: "10px 4px",
                cursor: "pointer",
                fontFamily: "inherit",
                fontSize: 11,
                fontWeight: 650,
                color: active ? C.ink : C.sub,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: active ? t.color : C.muted,
                }}
              />
              {t.label}
            </button>
          );
        })}
      </div>

      <div style={{ padding: 10, borderBottom: `1px solid ${C.border}` }}>
        <input
          value={search}
          onChange={(e) => onSearchChange?.(e.target.value)}
          placeholder={`Search ${tab}…`}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "8px 10px",
            border: `1px solid ${C.border}`,
            borderRadius: C.radiusSm,
            fontFamily: "inherit",
            fontSize: 12,
            color: C.ink,
            background: C.bg,
          }}
        />
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 10 }}>
        {loading && (
          <div style={{ fontSize: 12, color: C.muted, padding: 8 }}>Loading…</div>
        )}
        {!loading && items.length === 0 && (
          <div style={{ fontSize: 12, color: C.muted, padding: 8 }}>No items found.</div>
        )}
        {!loading &&
          items.map((item) => {
            const key =
              tab === "exercises"
                ? `ex-${item.movement_id}`
                : tab === "blocks"
                  ? `bl-${item.movement_block_id}`
                  : `wk-${item.program_workout_id}`;
            return (
              <LibraryCard
                key={key}
                item={item}
                tab={tab}
                selected={selectedKey === key}
                onSelect={onSelect}
                onDragStart={onDragStart}
                onInspect={tab === "exercises" ? null : onInspect}
              />
            );
          })}
      </div>
    </aside>
  );
}
