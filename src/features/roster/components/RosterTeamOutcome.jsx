import { C } from "../../../lib/theme";
import { rosterTeamOutcomeLabel } from "../rosterLabels";

// Team column for one result: the team name plus a "new" tag when this import
// would create it. Team errors fall back to the full explanatory label.
export function RosterTeamOutcome({result}){
  if(result.team_status==="error")return rosterTeamOutcomeLabel(result);
  if(!result.team_name)return<span style={{color:C.muted}}>—</span>;
  return(
    <span style={{display:"inline-flex",alignItems:"center",gap:6}}>
      {result.team_name}
      {(result.team_status==="would_create_team"||result.team_status==="created_team")&&<span style={{fontSize:9,fontWeight:700,padding:"1px 5px",borderRadius:4,background:C.limeXl,color:C.ink}}>new</span>}
    </span>
  );
}
