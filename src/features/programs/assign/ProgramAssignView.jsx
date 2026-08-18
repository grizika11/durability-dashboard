import { C } from "../../../lib/theme";
import { fieldInputStyle, primaryButtonStyle, cardStyle } from "../programStyles";
import AthletePicker from "./components/AthletePicker";
import AssignmentResults from "./components/AssignmentResults";
import { useProgramAssign } from "./useProgramAssign";

/**
 * Mass-assign a published builder program to many athletes.
 * Layout skeleton — logic lives in useProgramAssign / assignmentModel.
 */
export default function ProgramAssignView({ organization, athletes }) {
  const vm = useProgramAssign({ organization, athletes });

  return (
    <div>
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
          <div style={{ fontSize: 12, fontWeight: 650, color: C.ink, marginBottom: 6 }}>
            {vm.assignCopy.pickProgram}
          </div>
          <select
            value={vm.programId}
            onChange={(e) => vm.setProgramId(e.target.value)}
            style={fieldInputStyle}
            disabled={vm.loading || !vm.publishedPrograms.length}
          >
            {!vm.publishedPrograms.length && (
              <option value="">{vm.assignCopy.emptyPrograms}</option>
            )}
            {vm.publishedPrograms.map((p) => (
              <option key={p.program_id} value={p.program_id}>
                {p.name || `Program ${p.program_id}`}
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
