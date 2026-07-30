import {
  groupRosterResults,
  rosterDisplayName,
  rosterNormalizeName,
} from "../../lib/rosterParse";

// Roster data model — one identity:
//
// • A "row" is a client-side draft (session state: `rows`). Its identity is the
//   stable string `id` ("row-3" for file rows, "manual-N" for manual entries),
//   assigned once at construction and never rewritten after a row enters
//   state. `row.row` is the original spreadsheet row
//   NUMBER — shown to the user and used as the wire correlation token for one
//   request.
// • A "result" is one Edge Function outcome (session state: `results`). The
//   server echoes `row`; stampResultIds joins each response back to the rows
//   that were SENT on the wire and stamps the row's `id` onto the result before
//   it enters state (the reducer's RECEIVE_RESULTS enforces this). Results the
//   server invented for rows we no longer hold get an `orphan-…` id.
// • Every result↔row join is `result.id === row.id` — no row-number or email
//   matching. Email stays mutable and non-unique; row numbers stay display-only
//   after the send.
// • `_rowId` on display-error entries is the backing row's `id` (null for
//   orphans), so render code can get back to the editable row exactly.
// • `row.editedSinceCheck` marks rows changed since the last server check; the
//   Needs-attention list is derived from it (see buildRosterDisplayErrors) —
//   there is no sticky error-id state.

function rosterServerErrorForRow(row,errors){
  return errors.find(r=>r.id===row.id);
}

function rosterRowIsResolved(row,grouped){
  return grouped.created.some(r=>r.id===row.id)||grouped.duplicates.some(r=>r.id===row.id)||grouped.emailFailures.some(r=>r.id===row.id);
}

function rosterNameMismatchResolved(serverErr,row){
  if(!serverErr?.existing_name)return false;
  return rosterNormalizeName(rosterDisplayName(row))===rosterNormalizeName(serverErr.existing_name);
}

function rosterErrorEntryForRow(row,serverErr,edited){
  if(row.clientStatus==="invalid"){
    return{row:row.row,email:row.email,status:"invalid",reason:row.clientReason,_rowId:row.id};
  }
  const base=serverErr
    ?{...serverErr,row:row.row,email:row.email,_rowId:row.id}
    :{row:row.row,email:row.email,_rowId:row.id};
  if(!edited&&serverErr){
    return{...base,reason:serverErr.reason,status:serverErr.status};
  }
  if(serverErr?.reason==="name_mismatch"&&serverErr.existing_name&&!rosterNameMismatchResolved(serverErr,row)){
    return{
      ...base,
      reason:"name_mismatch",
      status:"conflict",
      existing_name:serverErr.existing_name,
      roster_name:rosterDisplayName(row),
    };
  }
  return{...base,reason:"pending_recheck",status:"pending_recheck"};
}

// Needs-attention membership is derived, not stored: a row belongs when it is
// client-invalid, has a server-error result (joined by id), or was edited since
// the last check — unless a success result already resolved it.
export function buildRosterDisplayErrors(rows,results,dryRun){
  const grouped=groupRosterResults(results,dryRun);
  const entries=[];

  rows.forEach(row=>{
    if(rosterRowIsResolved(row,grouped))return;
    const serverErr=rosterServerErrorForRow(row,grouped.errors);
    if(row.clientStatus!=="invalid"&&!serverErr&&!row.editedSinceCheck)return;
    entries.push(rosterErrorEntryForRow(row,serverErr,!!row.editedSinceCheck));
  });

  const rowIds=new Set(rows.map(row=>row.id));
  grouped.errors.forEach(r=>{
    if(!rowIds.has(r.id))entries.push({...r,_rowId:null});
  });

  return entries.sort((a,b)=>a.row-b.row);
}
