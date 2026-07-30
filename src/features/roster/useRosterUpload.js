import { useEffect, useMemo, useReducer, useState } from "react";
import {
  buildManualRosterRow,
  getRosterRowsPendingServerCheck,
  groupRosterResults,
  stampResultIds,
  validateRosterRows,
} from "../../lib/rosterParse";
import { initialRosterSession, rosterSessionReducer } from "./rosterSession";
import { buildRosterDisplayErrors } from "./rosterDisplayErrors";
import { parseRosterFile } from "./rosterFileImport";
import { uploadRosterRows } from "./rosterUploadService";
import {
  rosterAttachedSectionLabel,
  rosterCreatedSectionDescription,
  rosterCreatedSectionLabel,
  rosterMovedNotice,
} from "./rosterLabels";

// Owns the whole roster upload session: reducer state, derived views of it, and
// every action the UI can take. Session truth (step, rows, results, error,
// recheck/recently-moved state) lives in the reducer; UI-ephemeral state (drag
// hover, uploading flag, batch progress) stays here in useState.
//
// The view layer renders what this returns and calls the actions — it holds no
// roster logic of its own.
export function useRosterUpload({organization,onImported}){
  const[session,dispatch]=useReducer(rosterSessionReducer,initialRosterSession);
  const{step,entryMethod,fileName,rows,results,resultsDryRun,error,recentlyMoved,recheckingRowIds}=session;
  const[uploading,setUploading]=useState(false);
  const[progress,setProgress]=useState(null);

  const validRows=rows.filter(r=>r.clientStatus==="valid");
  const groupedResults=groupRosterResults(results,resultsDryRun);
  const orgName=organization?.name||"your organization";
  const displayErrors=useMemo(
    ()=>buildRosterDisplayErrors(rows,results,resultsDryRun),
    [rows,results,resultsDryRun]
  );
  // A row is only "ready to import" when nothing already flagged it.
  const pendingServerCheckRows=useMemo(()=>{
    const problemIds=new Set(displayErrors.map(result=>result._rowId).filter(Boolean));
    return getRosterRowsPendingServerCheck(rows,results).filter(row=>!problemIds.has(row.id));
  },[rows,results,displayErrors]);
  const recheckReadyCount=displayErrors.filter(r=>r.reason==="pending_recheck"||r.status==="pending_recheck").length;

  useEffect(()=>{
    if(!recentlyMoved)return;
    const timer=setTimeout(()=>dispatch({type:"SET_RECENTLY_MOVED",value:null}),4000);
    return()=>clearTimeout(timer);
  },[recentlyMoved]);

  function rowForResult(result){
    return rows.find(r=>r.id===(result._rowId??result.id));
  }

  async function handleFile(file){
    if(!file)return;
    dispatch({type:"BEGIN_FILE"});
    try{
      const built=await parseRosterFile(file);
      dispatch({type:"FILE_READY",fileName:file.name,rows:built});
      const uploadRows=built.filter(r=>r.clientStatus==="valid");
      if(uploadRows.length)await runUpload(true,uploadRows,false);
    }catch(e){
      dispatch({type:"SET_ERROR",message:e.message||"Could not parse file"});
    }
  }

  function startManualEntry(){
    dispatch({type:"START_MANUAL"});
    setProgress(null);
  }

  function updateManualRow(id,field,value){
    dispatch({type:"UPDATE_MANUAL_ROW",id,field,value});
  }

  function addManualRow(){
    dispatch({type:"ADD_MANUAL_ROW"});
  }

  function removeManualRow(id){
    dispatch({type:"REMOVE_MANUAL_ROW",id});
  }

  async function reviewManualRows(){
    const built=rows
      .map(row=>buildManualRosterRow(row,row.row))
      .filter(row=>row.email||row.full_name);
    if(!built.length){
      dispatch({type:"SET_ERROR",message:"Add at least one person before checking the roster"});
      return;
    }
    const checked=validateRosterRows(built);
    dispatch({type:"SET_ROWS",rows:checked,step:"results"});
    const uploadRows=checked.filter(row=>row.clientStatus==="valid");
    if(uploadRows.length)await runUpload(true,uploadRows,false);
  }

  function updateRow(id,field,value){
    dispatch({type:"UPDATE_ROW",id,field,value});
  }

  function removeRow(id){
    dispatch({type:"REMOVE_ROW",id});
  }

  function removeAllProblemRows(){
    dispatch({
      type:"REMOVE_PROBLEM_ROWS",
      rowIds:displayErrors.map(entry=>entry._rowId).filter(Boolean),
      orphanResultIds:displayErrors.filter(entry=>!entry._rowId).map(entry=>entry.id).filter(Boolean),
    });
  }

  async function runUpload(dryRun,sourceRows,merge=false){
    if(!organization?.id){
      dispatch({type:"SET_ERROR",message:"No organization selected"});
      return;
    }
    const uploadRows=(sourceRows||rows).filter(r=>r.clientStatus==="valid");
    if(!uploadRows.length){
      dispatch({type:"SET_ERROR",message:"No valid roster rows to upload"});
      return;
    }
    if(!dryRun&&!window.confirm(`Create or attach ${uploadRows.length} roster users? New users will receive an invitation email.`))return;

    dispatch({type:"BEGIN_UPLOAD",dryRun});
    setUploading(true);

    const allResults=await uploadRosterRows({
      organizationId:organization.id,
      rows:uploadRows,
      dryRun,
      onProgress:setProgress,
      onError:message=>dispatch({type:"SET_ERROR",message}),
    });

    // Stamp against the rows that were sent on the wire, never later-edited
    // live rows, so every result keeps the identity of the row it answers.
    const stamped=stampResultIds(allResults,uploadRows);
    dispatch({type:"RECEIVE_RESULTS",results:stamped,dryRun,merge,sourceRows:uploadRows});
    setUploading(false);
    if(!dryRun)onImported?.();
    return stamped;
  }

  function showMovedRows(checkedRows,checkedResults){
    const checkedRowIds=new Set(checkedRows.map(row=>row.id));
    const createdIds=[];
    const duplicateIds=[];
    checkedResults.forEach(result=>{
      if(!checkedRowIds.has(result.id))return;
      if(result.status==="would_create"||result.status==="invited")createdIds.push(result.id);
      if(["would_attach","attached","already_member"].includes(result.status))duplicateIds.push(result.id);
    });
    if(!createdIds.length&&!duplicateIds.length)return;
    dispatch({type:"SET_RECENTLY_MOVED",value:{
      createdIds,
      duplicateIds,
      createdCount:createdIds.length,
      duplicateCount:duplicateIds.length,
      createdLabel:checkedResults.some(result=>result.status==="would_create")?"Will be invited":"Invited",
    }});
  }

  async function recheckErrorRows(){
    const targetIds=new Set(
      displayErrors.filter(r=>r.reason==="pending_recheck"||r.status==="pending_recheck").map(r=>r._rowId).filter(Boolean)
    );
    if(!targetIds.size){
      dispatch({type:"SET_ERROR",message:"Fix rows until they show Ready to recheck, then try again"});
      return;
    }

    const revalidated=validateRosterRows(rows,results);
    dispatch({type:"SET_ROWS",rows:revalidated});

    const stillInvalid=revalidated.filter(r=>targetIds.has(r.id)&&r.clientStatus==="invalid");
    const readyToCheck=revalidated.filter(r=>targetIds.has(r.id)&&r.clientStatus==="valid");

    if(!readyToCheck.length){
      dispatch({type:"SET_ERROR",message:stillInvalid.length?"Fix the highlighted rows before rechecking":"No rows to recheck"});
      return;
    }

    dispatch({type:"SET_ERROR",message:stillInvalid.length?`${stillInvalid.length} row(s) still need fixes. Rechecking ${readyToCheck.length} valid row(s)...`:""});
    dispatch({type:"SET_RECENTLY_MOVED",value:null});
    dispatch({type:"SET_RECHECKING",ids:readyToCheck.map(r=>r.id)});
    try{
      const checkedResults=await runUpload(true,readyToCheck,true);
      showMovedRows(readyToCheck,checkedResults||[]);
    }finally{
      dispatch({type:"SET_RECHECKING",ids:[]});
    }
  }

  function resetUpload(){
    dispatch({type:"RESET"});
    setProgress(null);
  }

  return{
    // Session state
    step,entryMethod,fileName,rows,results,resultsDryRun,error,recentlyMoved,recheckingRowIds,
    // Transient upload state
    uploading,progress,
    // Derived views
    validRows,groupedResults,displayErrors,pendingServerCheckRows,recheckReadyCount,orgName,
    movedNotice:rosterMovedNotice(recentlyMoved),
    createdLabel:rosterCreatedSectionLabel(groupedResults),
    createdDescription:rosterCreatedSectionDescription(groupedResults),
    attachedLabel:rosterAttachedSectionLabel(groupedResults),
    rowForResult,
    // Actions
    handleFile,startManualEntry,updateManualRow,addManualRow,removeManualRow,reviewManualRows,
    updateRow,removeRow,removeAllProblemRows,runUpload,recheckErrorRows,resetUpload,
  };
}
