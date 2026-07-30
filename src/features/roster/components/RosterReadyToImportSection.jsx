import { forwardRef } from "react";
import { C } from "../../../lib/theme";
import { rosterDisplayName } from "../../../lib/rosterParse";
import { RosterTrashIcon } from "./RosterTrashIcon";

const COLUMNS="1fr 1.2fr .85fr .55fr .65fr 40px";

// Rows that passed file validation but have not been checked against existing
// accounts yet — they get checked when the admin confirms the import.
export const RosterReadyToImportSection=forwardRef(function RosterReadyToImportSection({rows,onRemoveRow},ref){
  return(
    <div ref={ref} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:0,overflow:"hidden"}}>
      <div style={{display:"flex",gap:12,alignItems:"flex-start",padding:"13px 18px",background:C.limeXl}}>
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.2} style={{marginTop:1,flexShrink:0}}><path d="M20 6 9 17l-5-5"/></svg>
        <div>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{fontSize:15,fontWeight:800,color:C.ink}}>Ready to import</div>
            <span style={{fontSize:11,fontWeight:800,borderRadius:999,padding:"2px 8px",background:C.surface,color:C.ink}}>{rows.length}</span>
          </div>
          <div style={{fontSize:12,color:C.sub,marginTop:4}}>These rows pass file validation and will be checked against existing accounts when you confirm the import.</div>
        </div>
      </div>
      <div style={{padding:"16px 18px 18px"}}>
        <div style={{border:`1px solid ${C.border}`,borderRadius:C.radiusSm,overflow:"hidden"}}>
          <div style={{display:"grid",gridTemplateColumns:COLUMNS,background:C.bg,borderBottom:`1px solid ${C.border}`}}>
            {["Name","Email","Team","Grade","DOB",""].map((heading,index)=><div key={`${heading}-${index}`} style={{padding:"9px 12px",fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".06em"}}>{heading}</div>)}
          </div>
          {rows.map((row,index)=>(
            <div key={row.id} style={{display:"grid",gridTemplateColumns:COLUMNS,borderBottom:index<rows.length-1?`1px solid ${C.border}`:"none",alignItems:"center"}}>
              <div style={{padding:"9px 12px"}}>
                <div style={{fontSize:13,color:C.ink}}>{rosterDisplayName(row)}</div>
                <div style={{fontSize:10,fontWeight:700,color:C.muted,marginTop:2}}>Ready for import</div>
              </div>
              <div style={{padding:"9px 12px",fontSize:12,color:C.sub,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{row.email}</div>
              <div style={{padding:"9px 12px",fontSize:12,color:C.sub}}>{row.team||<span style={{color:C.muted}}>—</span>}</div>
              <div style={{padding:"9px 12px",fontSize:12,color:C.sub}}>{row.grade||<span style={{color:C.muted}}>—</span>}</div>
              <div style={{padding:"9px 12px",fontSize:12,color:C.sub}}>{row.date_of_birth||<span style={{color:C.muted}}>—</span>}</div>
              <div style={{padding:"4px"}}>
                <button onClick={()=>onRemoveRow(row.id)} title="Remove row" style={{background:"none",border:"none",padding:6,cursor:"pointer",color:C.muted,display:"grid",placeItems:"center"}}><RosterTrashIcon/></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
