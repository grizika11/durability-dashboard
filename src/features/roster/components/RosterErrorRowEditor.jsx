import { C, sc, sf } from "../../../lib/theme";
import { rosterDateValueForInput, rosterDisplayName } from "../../../lib/rosterParse";
import { rosterErrorReasonLabel, rosterReasonLabel } from "../rosterLabels";
import { rosterFieldInputStyle } from "../rosterStyles";
import { RosterTrashIcon } from "./RosterTrashIcon";

// One editable needs-attention row. Editing any field marks the row
// edited-since-check, which is what makes it "Ready to recheck" — the pill at
// the bottom reflects that transition.
export function RosterErrorRowEditor({entry,row,isRechecking,onUpdateRow,onRemoveRow}){
  const invalidDob=entry.reason==="invalid_dob"||row.clientReason==="invalid_dob";
  const pendingRecheck=entry.reason==="pending_recheck"||entry.status==="pending_recheck";

  return(
    <div style={{padding:"14px",background:sf(20),border:`1px solid ${sc(20)}33`,borderRadius:C.radiusSm}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",marginBottom:10}}>
        <div style={{fontSize:12,color:entry.reason==="pending_recheck"?C.ink:sc(20),fontWeight:700}}>{isRechecking?"Checking…":rosterErrorReasonLabel(entry.reason,entry)}</div>
        <div style={{display:"flex",gap:4,alignItems:"center"}}>
          <span style={{fontSize:11,color:C.muted}}>Row {entry.row}</span>
          <button onClick={()=>onRemoveRow(row.id)} title="Remove row" style={{background:"none",border:"none",padding:6,cursor:"pointer",color:C.muted,display:"grid",placeItems:"center"}}><RosterTrashIcon/></button>
        </div>
      </div>
      {entry.status==="conflict"&&entry.reason==="name_mismatch"&&entry.existing_name&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
          <div style={{padding:"8px 10px",background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radiusSm}}>
            <div style={{fontSize:10,fontWeight:700,color:C.muted,textTransform:"uppercase",letterSpacing:".06em",marginBottom:4}}>Existing account</div>
            <div style={{fontSize:12,color:C.ink}}>{entry.existing_name}</div>
          </div>
          <div style={{padding:"8px 10px",background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radiusSm}}>
            <div style={{fontSize:10,fontWeight:700,color:C.muted,textTransform:"uppercase",letterSpacing:".06em",marginBottom:4}}>Your file says</div>
            <div style={{fontSize:12,color:C.ink}}>{entry.roster_name||rosterDisplayName(row)}</div>
          </div>
        </div>
      )}
      <div style={{display:"grid",gridTemplateColumns:"1.4fr 1fr 100px",gap:8,alignItems:"end"}}>
        <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Email
          <input value={row.email} onChange={e=>onUpdateRow(row.id,"email",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}} placeholder="jordan@example.com"/>
        </label>
        <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Full name
          <input value={row.full_name||rosterDisplayName(row)} onChange={e=>onUpdateRow(row.id,"full_name",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}} placeholder="Jordan Lee"/>
        </label>
        <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Role
          <select value={row.role} onChange={e=>onUpdateRow(row.id,"role",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}}>
            <option value="user">user</option>
            <option value="admin">admin</option>
          </select>
        </label>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"minmax(140px,1fr) 110px 130px",gap:8,marginTop:8,alignItems:"end"}}>
        <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Team (optional)
          <input value={row.team||""} onChange={e=>onUpdateRow(row.id,"team",e.target.value)} list="roster-team-options" style={{...rosterFieldInputStyle,marginTop:5}} placeholder="Varsity"/>
        </label>
        <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Grade (optional)
          <input value={row.grade||""} onChange={e=>onUpdateRow(row.id,"grade",e.target.value)} maxLength={24} style={{...rosterFieldInputStyle,marginTop:5}} placeholder="7 / Junior / etc"/>
        </label>
        <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>DOB (optional)
          <input type="date" value={rosterDateValueForInput(row.date_of_birth)} onChange={e=>onUpdateRow(row.id,"date_of_birth",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}}/>
        </label>
      </div>
      {invalidDob&&row.date_of_birth&&<div style={{marginTop:6,fontSize:11,color:C.sub}}>Uploaded DOB: <code style={{fontFamily:"ui-monospace,SFMono-Regular,Menlo,monospace",color:C.ink}}>{row.date_of_birth}</code></div>}
      <div style={{marginTop:8}}>
        <span style={{fontSize:10,fontWeight:800,borderRadius:999,padding:"3px 7px",background:isRechecking?C.bg:row.clientStatus==="valid"&&pendingRecheck?C.limeXl:row.clientStatus==="valid"?C.bg:sf(20),color:isRechecking?C.sub:row.clientStatus==="valid"&&pendingRecheck?C.ink:row.clientStatus==="valid"?C.sub:sc(20)}}>
          {isRechecking?"Checking…":row.clientStatus==="invalid"?rosterReasonLabel(row.clientReason):pendingRecheck?"Ready to recheck":entry.reason==="name_mismatch"?"Name still doesn't match":rosterReasonLabel(entry.reason)}
        </span>
      </div>
    </div>
  );
}
