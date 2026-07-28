import { forwardRef } from "react";
import { C, sc } from "../../../lib/theme";
import { rosterResultDisplayName } from "../rosterLabels";
import { RosterTeamOutcome } from "./RosterTeamOutcome";
import { RosterTrashIcon } from "./RosterTrashIcon";

const COLUMNS="1fr 1.2fr .85fr .55fr .65fr 40px";

// Accounts that were invited, or will be invited once the import is confirmed.
// Only not-yet-committed rows ("would_create") stay removable.
export const RosterCreatedSection=forwardRef(function RosterCreatedSection({results,rows,label,description,recentlyMoved,rowForResult,onRemoveRow},ref){
  return(
    <div ref={ref} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:0,overflow:"hidden"}}>
      <div style={{display:"flex",gap:12,alignItems:"flex-start",padding:"13px 18px",background:C.limeXl}}>
        <div style={{display:"flex",gap:10,alignItems:"flex-start"}}>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.2} style={{marginTop:1,flexShrink:0}}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>
          <div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{fontSize:15,fontWeight:800,color:C.ink}}>{label}</div>
              <span style={{fontSize:11,fontWeight:800,borderRadius:999,padding:"2px 8px",background:C.surface,color:C.ink}}>{results.length}</span>
            </div>
            <div style={{fontSize:12,color:C.sub,marginTop:4}}>{description}</div>
          </div>
        </div>
      </div>
      <div style={{padding:"16px 18px 18px"}}>
        <div style={{border:`1px solid ${C.border}`,borderRadius:C.radiusSm,overflow:"hidden"}}>
          <div style={{display:"grid",gridTemplateColumns:COLUMNS,background:C.bg,borderBottom:`1px solid ${C.border}`}}>
            {["Name","Email","Team","Grade","DOB",""].map((h,i)=><div key={`${h}-${i}`} style={{padding:"9px 12px",fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".06em"}}>{h}</div>)}
          </div>
          {results.map((r,i)=>{
            const row=rowForResult(r);
            const recentlyMovedHere=!!row&&recentlyMoved?.createdIds.includes(row.id);
            return(
              <div key={r.id} style={{display:"grid",gridTemplateColumns:COLUMNS,borderBottom:i<results.length-1?`1px solid ${C.border}`:"none",alignItems:"center",background:recentlyMovedHere?C.limeXl:"transparent"}}>
                <div style={{padding:"9px 12px"}}>
                  <div style={{fontSize:13,color:C.ink}}>{rosterResultDisplayName(r,rows)}</div>
                  <div style={{fontSize:10,fontWeight:700,color:C.muted,marginTop:2}}>{r.status==="would_create"?"Will be invited":"Invited"}</div>
                </div>
                <div style={{padding:"9px 12px",fontSize:12,color:C.sub,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.email}</div>
                <div style={{padding:"9px 12px",fontSize:12,color:r.team_status==="error"?sc(20):C.sub}}><RosterTeamOutcome result={r}/></div>
                <div style={{padding:"9px 12px",fontSize:12,color:C.sub}}>{row?.grade||<span style={{color:C.muted}}>—</span>}</div>
                <div style={{padding:"9px 12px",fontSize:12,color:C.sub}}>{row?.date_of_birth||<span style={{color:C.muted}}>—</span>}</div>
                <div style={{padding:"4px"}}>
                  {row&&r.status==="would_create"&&<button onClick={()=>onRemoveRow(row.id)} title="Remove row" style={{background:"none",border:"none",padding:6,cursor:"pointer",color:C.muted,display:"grid",placeItems:"center"}}><RosterTrashIcon/></button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
