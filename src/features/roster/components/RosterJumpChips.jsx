import { C, sc, sf } from "../../../lib/theme";

function ChipChevron(){
  return<svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="6 9 12 15 18 9"/></svg>;
}

// Clickable summary chips that jump to the matching results section. `onJump`
// receives a section key ("errors", "ready", "created", "emailFailures",
// "members") so this stays unaware of the section refs.
export function RosterJumpChips({displayErrorCount,pendingCount,grouped,createdLabel,attachedLabel,onJump}){
  return(
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      {displayErrorCount>0&&(
        <button onClick={()=>onJump("errors")} style={{display:"inline-flex",alignItems:"center",gap:6,background:`${sc(20)}24`,color:sc(20),border:"none",borderRadius:999,padding:"8px 14px",fontSize:13,fontWeight:800,fontFamily:"inherit",cursor:"pointer"}}>
          Needs attention: {displayErrorCount}
          <ChipChevron/>
        </button>
      )}
      {pendingCount>0&&(
        <button onClick={()=>onJump("ready")} style={{display:"inline-flex",alignItems:"center",gap:6,background:C.limeXl,color:C.ink,border:"none",borderRadius:999,padding:"8px 14px",fontSize:13,fontWeight:800,fontFamily:"inherit",cursor:"pointer"}}>
          Ready to import: {pendingCount}
          <ChipChevron/>
        </button>
      )}
      {grouped.created.length>0&&(
        <button onClick={()=>onJump("created")} style={{display:"inline-flex",alignItems:"center",gap:6,background:C.limeXl,color:C.ink,border:"none",borderRadius:999,padding:"8px 14px",fontSize:13,fontWeight:800,fontFamily:"inherit",cursor:"pointer"}}>
          {createdLabel}: {grouped.created.length}
          <ChipChevron/>
        </button>
      )}
      {grouped.emailFailures.length>0&&(
        <button onClick={()=>onJump("emailFailures")} style={{display:"inline-flex",alignItems:"center",gap:6,background:sf(45),color:sc(45),border:"none",borderRadius:999,padding:"8px 14px",fontSize:13,fontWeight:800,fontFamily:"inherit",cursor:"pointer"}}>
          Invitation email failed: {grouped.emailFailures.length}
          <ChipChevron/>
        </button>
      )}
      {grouped.attached.length>0&&(
        <button onClick={()=>onJump("members")} style={{display:"inline-flex",alignItems:"center",gap:6,background:C.surface,color:C.sub,border:`1px solid ${C.border}`,borderRadius:999,padding:"8px 14px",fontSize:13,fontWeight:800,fontFamily:"inherit",cursor:"pointer"}}>
          {attachedLabel}: {grouped.attached.length}
          <ChipChevron/>
        </button>
      )}
      {grouped.alreadyMembers.length>0&&(
        <button onClick={()=>onJump("members")} style={{display:"inline-flex",alignItems:"center",gap:6,background:C.surface,color:C.sub,border:`1px solid ${C.border}`,borderRadius:999,padding:"8px 14px",fontSize:13,fontWeight:800,fontFamily:"inherit",cursor:"pointer"}}>
          Already in organization: {grouped.alreadyMembers.length}
          <ChipChevron/>
        </button>
      )}
    </div>
  );
}
