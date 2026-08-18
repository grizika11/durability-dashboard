import { C } from "../../../../lib/theme";
import { assignmentStatusDescription, assignmentStatusLabel } from "../assignLabels";

const ORDER = [
  "assigned",
  "already_assigned",
  "has_live_program",
  "not_in_organization",
  "failed",
];

export default function AssignmentResults({
  results,
  grouped,
  athletes,
  displayName,
}) {
  if (!results) return null;

  const nameById = new Map((athletes || []).map((a) => [a.id, displayName(a)]));

  return (
    <div style={{ marginTop: 20 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 8 }}>
        Results · {results.assigned} assigned · {results.skipped} skipped of {results.requested}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {ORDER.map((status) => {
          const count = grouped?.[status]?.length || 0;
          if (!count) return null;
          return (
            <a
              key={status}
              href={`#assign-${status}`}
              style={{
                fontSize: 12,
                color: C.ink,
                background: C.bg,
                border: `1px solid ${C.border}`,
                borderRadius: 999,
                padding: "4px 10px",
                textDecoration: "none",
                fontFamily: "inherit",
              }}
            >
              {assignmentStatusLabel(status)} ({count})
            </a>
          );
        })}
      </div>
      {ORDER.map((status) => {
        const rows = grouped?.[status] || [];
        if (!rows.length) return null;
        return (
          <div key={status} id={`assign-${status}`} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, marginBottom: 4 }}>
              {assignmentStatusLabel(status)}
            </div>
            <div style={{ fontSize: 12, color: C.sub, marginBottom: 6 }}>
              {assignmentStatusDescription(status)}
            </div>
            {rows.map((row) => (
              <div
                key={`${row.athlete_id}-${status}`}
                style={{
                  fontSize: 12,
                  color: C.ink,
                  padding: "6px 0",
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
                {nameById.get(row.athlete_id) || row.athlete_id}
                {row.message ? ` · ${row.message}` : ""}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
