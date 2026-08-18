import { C } from "../../../lib/theme";
import { fieldInputStyle, primaryButtonStyle, cardStyle } from "../programStyles";
import AthletePicker from "./components/AthletePicker";
import AssignmentResults from "./components/AssignmentResults";
import { useProgramAssign } from "./useProgramAssign";
import { formatAssignProgramLabel, sourceChip } from "../programListModel";

function SourceChip({ source }) {
  const chip = sourceChip(source);
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 10,
        fontWeight: 700,
        color: chip.color,
        background: chip.background,
        borderRadius: 4,
        padding: "2px 6px",
        marginLeft: 8,
        whiteSpace: "nowrap",
        lineHeight: 1.4,
      }}
    >
      {chip.label}
    </span>
  );
}

/**
 * Mass-assign a program (builder or imported) to many athletes.
 * Layout skeleton — logic lives in useProgramAssign / assignmentModel.
 */
export default function ProgramAssignView({ organization, athletes, initialProgramId, onBack }) {
  const vm = useProgramAssign({ organization, athletes, initialProgramId });

  return (
    <div>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          style={{
            marginBottom: 12,
            padding: 0,
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
            fontSize: 13,
            fontWeight: 500,
            color: C.sub,
            cursor: "pointer",
          }}
        >
          ← Back to Programs
        </button>
      )}
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 750, color: C.ink }}>
          {vm.assignCopy.title}
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: C.sub }}>{vm.assignCopy.subtitle}</p>
      </div>

      {vm.error && (
        <div style={{ fontSize: 12, color: "#b91c1c", marginBottom: 12 }}>
          {vm.error.message || String(vm.error)}
        </div>
      )}

      <div
        style={{
          ...cardStyle,
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <label style={{ display: "block" }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 650,
              color: C.ink,
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
            }}
          >
            {vm.assignCopy.pickProgram}
            {vm.selectedProgram && <SourceChip source={vm.selectedProgram.source} />}
          </div>
          <select
            value={vm.programId}
            onChange={(e) => vm.setProgramId(e.target.value)}
            style={fieldInputStyle}
            disabled={vm.loading || !vm.programs.length}
          >
            {!vm.programs.length && (
              <option value="">
                {vm.loading ? "Loading programs…" : vm.assignCopy.emptyPrograms}
              </option>
            )}
            {vm.programs.map((p) => (
              <option key={p.program_id} value={p.program_id}>
                {formatAssignProgramLabel(p)}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "block", maxWidth: 220 }}>
          <div style={{ fontSize: 12, fontWeight: 650, color: C.ink, marginBottom: 6 }}>
            {vm.assignCopy.pickDate}
          </div>
          <input
            type="date"
            value={vm.startDate}
            onChange={(e) => vm.setStartDate(e.target.value)}
            style={fieldInputStyle}
          />
        </label>

        <div>
          <div style={{ fontSize: 12, fontWeight: 650, color: C.ink, marginBottom: 6 }}>
            {vm.assignCopy.pickAthletes}
          </div>
          <AthletePicker
            athletes={vm.athleteList}
            selection={vm.selection}
            onToggle={vm.toggle}
            onSelectAll={vm.selectAll}
            onClear={vm.clearAll}
            selectedCount={vm.selectedCount}
            loading={vm.athletesLoading}
            emptyLabel={vm.assignCopy.emptyAthletes}
            loadingLabel={vm.assignCopy.loadingAthletes}
            selectAllLabel={vm.assignCopy.selectAll}
            clearLabel={vm.assignCopy.clearAll}
            selectedCountLabel={vm.assignCopy.selectedCount}
            displayName={vm.athleteDisplayName}
          />
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 650, color: C.ink, marginBottom: 6 }}>
            {vm.assignCopy.previewTitle}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {vm.schedulePreview.map((row) => (
              <span
                key={row.day_index}
                style={{
                  fontSize: 11,
                  color: C.sub,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  padding: "4px 8px",
                  background: C.bg,
                }}
              >
                Day {row.day_index}: {row.scheduled_date}
              </span>
            ))}
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={vm.commit}
            disabled={
              vm.confirming ||
              !vm.selectedProgram ||
              !vm.selectedCount ||
              !vm.startDate
            }
            style={{
              ...primaryButtonStyle,
              opacity:
                vm.confirming ||
                !vm.selectedProgram ||
                !vm.selectedCount ||
                !vm.startDate
                  ? 0.5
                  : 1,
              cursor:
                vm.confirming ||
                !vm.selectedProgram ||
                !vm.selectedCount ||
                !vm.startDate
                  ? "not-allowed"
                  : "pointer",
            }}
          >
            {vm.confirming ? vm.assignCopy.confirming : vm.assignCopy.confirm}
          </button>
        </div>
      </div>

      <AssignmentResults
        results={vm.results}
        grouped={vm.groupedResults}
        athletes={vm.athleteList}
        displayName={vm.athleteDisplayName}
      />
    </div>
  );
}
