import { forwardRef } from "react";
import { C, sc, sf } from "../../../lib/theme";
import { rosterErrorReasonLabel } from "../rosterLabels";
import { RosterErrorRowEditor } from "./RosterErrorRowEditor";

// Needs-attention list. Most entries are editable rows; an entry with no
// backing row is an orphan (the server answered for a row the admin has since
// removed) and is reported read-only.
export const RosterErrorsSection=forwardRef(function RosterErrorsSection({entries,dryRun,uploading,recheckReadyCount,recheckingRowIds,rowForResult,onUpdateRow,onRemoveRow,onRemoveAllProblems,onRecheck},ref){
  return(
    <div ref={ref} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:0,overflow:"hidden"}}>
      <div style={{display:"flex",gap:12,alignItems:"center",padding:"13px 18px",background:`${sc(20)}24`,flexWrap:"wrap"}}>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={sc(20)} strokeWidth={2.5}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <div style={{fontSize:15,fontWeight:800,color:C.ink}}>{dryRun?"Needs fixing first":"Errors — please resolve"}</div>
          <span style={{fontSize:11,fontWeight:800,borderRadius:999,padding:"2px 8px",background:sc(20),color:"#fff"}}>{entries.length}</span>
        </div>
        <div style={{display:"flex",gap:8,alignItems:"flex-start",flexWrap:"wrap",justifyContent:"flex-end",marginLeft:"auto"}}>
          <button onClick={onRemoveAllProblems} disabled={uploading} style={{background:C.surface,color:uploading?C.muted:sc(20),border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",fontFamily:"inherit",fontWeight:700,cursor:uploading?"default":"pointer"}}>Remove all problems</button>
          <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4}}>
            <button onClick={onRecheck} disabled={uploading||!recheckReadyCount} style={{background:recheckReadyCount&&!uploading?C.lime:C.surface,color:recheckReadyCount&&!uploading?C.ink:C.muted,border:`1px solid ${recheckReadyCount&&!uploading?C.limeDim:C.border}`,borderRadius:8,padding:"8px 14px",fontFamily:"inherit",fontWeight:700,cursor:recheckReadyCount&&!uploading?"pointer":"default"}}>
              {uploading?"Working...":recheckReadyCount?`Recheck ${recheckReadyCount} fixed row${recheckReadyCount===1?"":"s"}`:"Recheck fixed rows"}
            </button>
            {!uploading&&!recheckReadyCount&&<span style={{fontSize:11,color:C.muted}}>Fix a row to enable recheck</span>}
          </div>
        </div>
      </div>
      <div style={{padding:"16px 18px 18px"}}>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          {entries.map((r,i)=>{
            const row=rowForResult(r);
            const errorKey=r._rowId||r.id||`orphan-${r.row}-${i}`;
            if(!row){
              return(
                <div key={errorKey} style={{padding:"14px",background:sf(20),border:`1px solid ${sc(20)}33`,borderRadius:C.radiusSm}}>
                  <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}>
                    <div>
                      <div style={{fontSize:13,fontWeight:700,color:C.ink}}>{r.email||"Unknown row"}</div>
                      <div style={{fontSize:12,color:sc(20),marginTop:6,fontWeight:600}}>{rosterErrorReasonLabel(r.reason,r)}</div>
                    </div>
                    <span style={{fontSize:11,color:C.muted}}>Row {r.row}</span>
                  </div>
                </div>
              );
            }
            return(
              <RosterErrorRowEditor
                key={errorKey}
                entry={r}
                row={row}
                isRechecking={recheckingRowIds.includes(row.id)}
                onUpdateRow={onUpdateRow}
                onRemoveRow={onRemoveRow}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
});
