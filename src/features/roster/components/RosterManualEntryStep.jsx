import { C } from "../../../lib/theme";
import { rosterFieldInputStyle } from "../rosterStyles";
import { RosterTrashIcon } from "./RosterTrashIcon";

// Step 2 (manual path): a small editable grid. Full name and email are
// required; role defaults to Athlete; team, grade, and DOB are optional. The
// last remaining row cannot be removed.
export function RosterManualEntryStep({rows,onUpdateRow,onAddRow,onRemoveRow,onBack,onReview}){
  return(
    <div style={{display:"flex",flexDirection:"column",gap:16,maxWidth:1000}}>
      <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:C.radius,padding:18}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",marginBottom:14,flexWrap:"wrap"}}>
          <div>
            <div style={{fontSize:16,fontWeight:800,color:C.ink}}>Add people manually</div>
            <div style={{fontSize:12,color:C.sub,marginTop:4}}>Email is required to create or connect each account.</div>
          </div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {rows.map((row,index)=>(
            <div key={row.id} style={{display:"grid",gridTemplateColumns:"28px minmax(135px,1fr) minmax(165px,1.2fr) 100px minmax(105px,.8fr) 120px 130px 36px",gap:8,alignItems:"end",padding:"12px",background:C.bg,border:`1px solid ${C.border}`,borderRadius:C.radiusSm}}>
              <div style={{fontSize:12,fontWeight:800,color:C.muted,paddingBottom:10,textAlign:"center"}}>{index+1}</div>
              <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Full name
                <input value={row.full_name} onChange={e=>onUpdateRow(row.id,"full_name",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}} placeholder="Jordan Lee"/>
              </label>
              <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Email
                <input type="email" value={row.email} onChange={e=>onUpdateRow(row.id,"email",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}} placeholder="jordan@example.com"/>
              </label>
              <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Role
                <select value={row.role} onChange={e=>onUpdateRow(row.id,"role",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}}>
                  <option value="user">Athlete</option>
                  <option value="admin">Administrator</option>
                </select>
              </label>
              <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Team (optional)
                <input value={row.team||""} onChange={e=>onUpdateRow(row.id,"team",e.target.value)} list="roster-team-options" style={{...rosterFieldInputStyle,marginTop:5}} placeholder="Varsity"/>
              </label>
              <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>Grade (optional)
                <input value={row.grade||""} onChange={e=>onUpdateRow(row.id,"grade",e.target.value)} maxLength={24} style={{...rosterFieldInputStyle,marginTop:5}} placeholder="7 / Junior / etc"/>
              </label>
              <label style={{fontSize:10,fontWeight:800,color:C.muted,textTransform:"uppercase",letterSpacing:".05em"}}>DOB (optional)
                <input type="date" value={row.date_of_birth||""} onChange={e=>onUpdateRow(row.id,"date_of_birth",e.target.value)} style={{...rosterFieldInputStyle,marginTop:5}}/>
              </label>
              <button type="button" onClick={()=>onRemoveRow(row.id)} disabled={rows.length===1} title="Remove person" style={{background:"none",border:"none",padding:9,cursor:rows.length===1?"default":"pointer",color:rows.length===1?C.border:C.muted,display:"grid",placeItems:"center"}}><RosterTrashIcon size={15}/></button>
            </div>
          ))}
        </div>
        <button type="button" onClick={onAddRow} style={{marginTop:14,background:C.bg,color:C.ink,border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 13px",fontFamily:"inherit",fontWeight:700,cursor:"pointer"}}>Add another person</button>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",gap:10}}>
        <button type="button" onClick={onBack} style={{background:C.surface,color:C.ink,border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 14px",fontFamily:"inherit",fontWeight:600,cursor:"pointer"}}>Back</button>
        <button type="button" onClick={onReview} style={{background:C.lime,color:C.ink,border:"none",borderRadius:8,padding:"10px 16px",fontFamily:"inherit",fontWeight:800,cursor:"pointer"}}>Check entries</button>
      </div>
    </div>
  );
}
