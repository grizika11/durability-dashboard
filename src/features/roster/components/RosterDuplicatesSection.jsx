import { forwardRef } from "react";
import { C, sc } from "../../../lib/theme";
import { rosterDuplicateNote, rosterResultDisplayName } from "../rosterLabels";
import { RosterTeamOutcome } from "./RosterTeamOutcome";
import { RosterTrashIcon } from "./RosterTrashIcon";

// Emails that already have an account: attached to this organization, about to
// be attached, or already a member. An existing role is never downgraded, so a
// role difference is reported rather than applied.
export const RosterDuplicatesSection=forwardRef(function RosterDuplicatesSection({results,rows,orgName,recentlyMoved,rowForResult,onRemoveRow},ref){
  return(
    <div ref={ref} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:0,overflow:"hidden"}}>
      <div style={{display:"flex",gap:10,alignItems:"center",padding:"13px 18px",background:C.border}}>
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={C.sub} strokeWidth={2.2}><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        <div style={{fontSize:15,fontWeight:800,color:C.ink}}>Already in the system</div>
        <span style={{fontSize:11,fontWeight:800,borderRadius:999,padding:"2px 8px",background:C.surface,color:C.sub}}>{results.length}</span>
      </div>
      <div style={{padding:"16px 18px 18px"}}>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {results.map(r=>{
            const row=rowForResult(r);
            const recentlyMovedHere=!!row&&recentlyMoved?.duplicateIds.includes(row.id);
            return(
              <div key={r.id} style={{padding:"12px 14px",background:recentlyMovedHere?C.limeXl:C.bg,border:`1px solid ${recentlyMovedHere?C.limeDim:C.border}`,borderRadius:C.radiusSm,display:"flex",justifyContent:"space-between",gap:12,alignItems:"start"}}>
                <div>
                  <div style={{fontSize:13,fontWeight:700,color:C.ink}}>{r.email}</div>
                  <div style={{fontSize:12,color:C.sub,marginTop:3}}>{rosterResultDisplayName(r,rows)}</div>
                  {r.team_status&&<div style={{fontSize:11,fontWeight:700,color:r.team_status==="error"?sc(20):C.sub,marginTop:5}}><RosterTeamOutcome result={r}/></div>}
                  <div style={{fontSize:12,color:C.sub,marginTop:6}}>
                    {rosterDuplicateNote(r,orgName)}
                    {r.role_differs&&` · existing role kept: ${r.existing_role} (roster requested ${r.roster_role})`}
                  </div>
                </div>
                {row&&<button onClick={()=>onRemoveRow(row.id)} title="Remove row" style={{background:"none",border:"none",padding:6,cursor:"pointer",color:C.muted,flexShrink:0}}><RosterTrashIcon/></button>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
