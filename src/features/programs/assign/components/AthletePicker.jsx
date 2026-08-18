import { C } from "../../../../lib/theme";

export default function AthletePicker({
  athletes,
  selection,
  onToggle,
  onSelectAll,
  onClear,
  selectedCount,
  loading,
  emptyLabel,
  loadingLabel,
  selectAllLabel,
  clearLabel,
  selectedCountLabel,
  displayName,
}) {
  if (loading) {
    return <div style={{ fontSize: 13, color: C.muted }}>{loadingLabel}</div>;
  }
  if (!athletes.length) {
    return <div style={{ fontSize: 13, color: C.muted }}>{emptyLabel}</div>;
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          marginBottom: 8,
        }}
      >
        <button
          type="button"
          onClick={onSelectAll}
          style={{
            border: "none",
            background: "transparent",
            color: C.ink,
            fontFamily: "inherit",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            padding: 0,
          }}
        >
          {selectAllLabel}
        </button>
        <button
          type="button"
          onClick={onClear}
          style={{
            border: "none",
            background: "transparent",
            color: C.sub,
            fontFamily: "inherit",
            fontSize: 12,
            cursor: "pointer",
            padding: 0,
          }}
        >
          {clearLabel}
        </button>
        <span style={{ fontSize: 12, color: C.sub }}>{selectedCountLabel(selectedCount)}</span>
      </div>
      <div
        style={{
          border: `1px solid ${C.border}`,
          borderRadius: C.radiusSm,
          maxHeight: 320,
          overflow: "auto",
          background: C.surface,
        }}
      >
        {athletes.map((athlete) => {
          const selected = selection.has(athlete.id);
          return (
            <button
              key={athlete.id}
              type="button"
              onClick={() => onToggle(athlete.id)}
              style={{
                display: "flex",
                width: "100%",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                border: "none",
                borderBottom: `1px solid ${C.border}`,
                background: selected ? `${C.lime}33` : C.surface,
                cursor: "pointer",
                fontFamily: "inherit",
                textAlign: "left",
                color: C.ink,
              }}
            >
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 4,
                  border: `1.5px solid ${selected ? C.limeDim : C.border}`,
                  background: selected ? C.lime : C.surface,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 13, fontWeight: 550 }}>{displayName(athlete)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
