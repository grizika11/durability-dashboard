import { useRef, useState } from "react";
import { C } from "../../../lib/theme";
import { downloadRosterTemplate } from "../rosterTemplate";

// Step 1: choose how the roster gets in — drop/browse a spreadsheet, or type
// entries by hand. Owns only its own drag-hover and hidden-file-input state.
export function RosterPickerStep({onFile,onStartManualEntry}){
  const fileRef=useRef(null);
  const[dragActive,setDragActive]=useState(false);

  return(
    <div style={{maxWidth:780}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",gap:16}}>
        <div onDragOver={e=>{e.preventDefault();setDragActive(true);}} onDragLeave={()=>setDragActive(false)} onDrop={e=>{e.preventDefault();setDragActive(false);onFile(e.dataTransfer.files?.[0]);}} onClick={()=>fileRef.current?.click()} style={{background:dragActive?C.limeXl:C.surface,border:`2px dashed ${dragActive?C.limeDim:C.border}`,borderRadius:C.radius,padding:"42px 28px",textAlign:"center",cursor:"pointer"}}>
          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{display:"none"}} onChange={e=>onFile(e.target.files?.[0])}/>
          <svg width={38} height={38} viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth={1.7} style={{margin:"0 auto 14px",display:"block"}}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>
          <div style={{fontSize:18,fontWeight:800,color:C.ink,marginBottom:6}}>Upload a roster</div>
          <div style={{fontSize:13,color:C.muted}}>Drop or choose a CSV, XLS, or XLSX file</div>
        </div>
        <button type="button" onClick={onStartManualEntry} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:"42px 28px",textAlign:"center",cursor:"pointer",fontFamily:"inherit"}}>
          <svg width={38} height={38} viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth={1.7} style={{margin:"0 auto 14px",display:"block"}}><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
          <div style={{fontSize:18,fontWeight:800,color:C.ink,marginBottom:6}}>Add people manually</div>
          <div style={{fontSize:13,color:C.muted}}>Type entries one by one</div>
        </button>
      </div>
      <button type="button" onClick={downloadRosterTemplate} style={{marginTop:12,background:"none",border:"none",padding:"12px 0",fontFamily:"inherit",fontSize:24,fontWeight:700,color:C.sub,cursor:"pointer",textDecoration:"underline",textUnderlineOffset:3}}>
        Download CSV template
      </button>
    </div>
  );
}
