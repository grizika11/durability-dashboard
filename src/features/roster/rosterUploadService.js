import { supabase } from "../../services/supabase";
import {
  classifyRosterUploadFailure,
  rosterTeamNameKey,
} from "../../lib/rosterParse";

// The Edge Function is invoked in chunks so a large roster cannot exceed the
// request limit or the function timeout.
export const ROSTER_UPLOAD_CHUNK_SIZE=40;

function chunkRosterRows(rows,size=ROSTER_UPLOAD_CHUNK_SIZE){
  const chunks=[];
  for(let i=0;i<rows.length;i+=size)chunks.push(rows.slice(i,i+size));
  return chunks;
}

// Sends validated rows to the `roster-upload` Edge Function, one chunk at a
// time, and returns the raw (unstamped) results the server reported.
//
// Failure handling differs by mode, and the difference is deliberate:
// • A dry run keeps going after a failed chunk and substitutes synthetic error
//   results, so the admin still sees the state of every row.
// • A real import stops at the first failure, because continuing could create
//   more accounts while the admin has no idea what already happened. When the
//   failure is indeterminate the chunk's rows may or may not exist, so the
//   message names the affected row range and asks for a fresh dry check.
//
// `onProgress`/`onError` are called in the same order the caller would have
// updated state inline; the caller owns stamping the results and committing
// them to the session.
export async function uploadRosterRows({organizationId,rows,dryRun,onProgress,onError}){
  const allResults=[];
  const assumedExistingTeamNames=new Set();
  const chunks=chunkRosterRows(rows);

  for(let i=0;i<chunks.length;i++){
    const chunk=chunks[i];
    onProgress?.({batch:i+1,total:chunks.length,processed:allResults.length});
    try{
      const{data,error:invokeError}=await supabase.functions.invoke("roster-upload",{
        body:{
          organization_id:organizationId,
          dry_run:dryRun,
          team_id:null,
          assumed_existing_team_names:dryRun?[...assumedExistingTeamNames]:undefined,
          rows:chunk.map(({id,row,email,first_name,last_name,role,date_of_birth,grade,team})=>({id,row,email,first_name,last_name,role,date_of_birth,grade,team})),
        },
      });
      if(invokeError)throw invokeError;
      if(!data?.results)throw new Error("Function returned no results");
      allResults.push(...data.results);
      if(dryRun){
        // Later chunks must know about teams an earlier chunk already decided to
        // create, or every chunk would claim to create the same team.
        data.results.forEach(result=>{
          if(result.team_status==="would_create_team"&&result.team_name){
            assumedExistingTeamNames.add(rosterTeamNameKey(result.team_name));
          }
        });
      }
    }catch(e){
      const failure=await classifyRosterUploadFailure(e,dryRun);
      if(dryRun||failure.indeterminate){
        allResults.push(...chunk.map(r=>({
          id:r.id,
          row:r.row,
          email:r.email,
          status:"error",
          reason:failure.reason,
        })));
      }
      onError?.(failure.indeterminate
        ?`Upload stopped. Users in rows ${chunk[0].row}-${chunk.at(-1).row} may have been created. Re-run a dry check to see current state.`
        :failure.message
      );
      if(!dryRun)break;
    }
  }

  onProgress?.({batch:chunks.length,total:chunks.length,processed:allResults.length});
  return allResults;
}
