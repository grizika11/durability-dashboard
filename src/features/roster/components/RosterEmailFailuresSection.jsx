import { forwardRef } from "react";
import { C, sc, sf } from "../../../lib/theme";
import { rosterResultDisplayName } from "../rosterLabels";
import { RosterTeamOutcome } from "./RosterTeamOutcome";
import { RosterTrashIcon } from "./RosterTrashIcon";

// The account and organization assignment succeeded but the invitation email did
// not send. Recoverable without a coach: the athlete can request an OTP in the
// iOS app.
export const RosterEmailFailuresSection=forwardRef(function RosterEmailFailuresSection({results,rows,rowForResult,onRemoveRow},ref){
  return(
    <div ref={ref} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:0,overflow:"hidden"}}>
      <div style={{display:"flex",gap:10,alignItems:"center",padding:"13px 18px",background:sf(45)}}>
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={sc(45)} strokeWidth={2.2}><path d="M4 4h16v16H4z"/><path d="m4 6 8 6 8-6"/><line x1="18" y1="3" x2="22" y2="7"/><line x1="22" y1="3" x2="18" y2="7"/></svg>
        <div>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{fontSize:15,fontWeight:800,color:C.ink}}>Created, but invitation email failed</div>
            <span style={{fontSize:11,fontWeight:800,borderRadius:999,padding:"2px 8px",background:C.surface,color:sc(45)}}>{results.length}</span>
          </div>
          <div style={{fontSize:12,color:C.sub,marginTop:4}}>The account and organization assignment are complete. The athlete can choose Email OTP in the iOS app to receive a fresh sign-in code.</div>
        </div>
      </div>
      <div style={{padding:"16px 18px 18px",display:"flex",flexDirection:"column",gap:10}}>
        {results.map(r=>{
          const row=rowForResult(r);
          return(
            <div key={r.id} style={{padding:"12px 14px",background:C.bg,border:`1px solid ${C.border}`,borderRadius:C.radiusSm,display:"flex",justifyContent:"space-between",gap:12,alignItems:"start"}}>
              <div>
                <div style={{fontSize:13,fontWeight:700,color:C.ink}}>{r.email}</div>
                <div style={{fontSize:12,color:C.sub,marginTop:3}}>{rosterResultDisplayName(r,rows)}</div>
                {r.team_status&&<div style={{fontSize:11,fontWeight:700,color:C.sub,marginTop:5}}><RosterTeamOutcome result={r}/></div>}
              </div>
              {row&&<button onClick={()=>onRemoveRow(row.id)} title="Remove row" style={{background:"none",border:"none",padding:6,cursor:"pointer",color:C.muted,flexShrink:0}}><RosterTrashIcon/></button>}
            </div>
          );
        })}
      </div>
    </div>
  );
});
