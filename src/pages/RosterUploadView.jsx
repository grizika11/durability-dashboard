import { C, sc, sf } from "../lib/theme";
import { useRosterUpload } from "../features/roster/useRosterUpload";
import { RosterPickerStep } from "../features/roster/components/RosterPickerStep";
import { RosterManualEntryStep } from "../features/roster/components/RosterManualEntryStep";
import { RosterResultsStep } from "../features/roster/components/RosterResultsStep";

// Page skeleton for the roster importer: page heading, the shared team datalist,
// the error banner, and one of the three steps. All roster behavior lives in
// `useRosterUpload` and the step components under features/roster.
export default function RosterUploadView({organization,teams,onImported}){
  const roster=useRosterUpload({organization,onImported});

  return(
    <div>
      <div style={{marginBottom:24}}>
        <h1 style={{fontSize:28,fontWeight:800,color:C.ink,margin:"0 0 4px"}}>Roster</h1>
        <p style={{margin:0,fontSize:14,color:C.sub}}>Upload a spreadsheet or add people manually to create and assign users to {organization?.name||"your organization"}</p>
      </div>

      {/* Shared by the manual-entry grid and the error editor, so it lives once at page level. */}
      <datalist id="roster-team-options">
        {(teams||[]).map(team=><option key={team.id} value={team.name}/>)}
      </datalist>

      {roster.error&&<div style={{background:sf(20),color:sc(20),border:`1px solid ${sc(20)}`,borderRadius:C.radiusSm,padding:"10px 12px",fontSize:13,fontWeight:700,marginBottom:16}}>{roster.error}</div>}

      {roster.step==="pick"&&(
        <RosterPickerStep onFile={roster.handleFile} onStartManualEntry={roster.startManualEntry}/>
      )}

      {roster.step==="manual"&&(
        <RosterManualEntryStep
          rows={roster.rows}
          onUpdateRow={roster.updateManualRow}
          onAddRow={roster.addManualRow}
          onRemoveRow={roster.removeManualRow}
          onBack={roster.resetUpload}
          onReview={roster.reviewManualRows}
        />
      )}

      {roster.step==="results"&&(
        <RosterResultsStep roster={roster} entryMethod={roster.entryMethod}/>
      )}
    </div>
  );
}
