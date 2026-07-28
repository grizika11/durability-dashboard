import { useRef } from "react";
import { C, sc } from "../../../lib/theme";
import { useSectionScroll } from "../useSectionScroll";
import { RosterJumpChips } from "./RosterJumpChips";
import { RosterReadyToImportSection } from "./RosterReadyToImportSection";
import { RosterCreatedSection } from "./RosterCreatedSection";
import { RosterEmailFailuresSection } from "./RosterEmailFailuresSection";
import { RosterDuplicatesSection } from "./RosterDuplicatesSection";
import { RosterErrorsSection } from "./RosterErrorsSection";

// Step 3: what the roster will do. Takes the `useRosterUpload` view-model whole
// rather than ~20 individual props, and owns the section refs the jump chips
// scroll to.
export function RosterResultsStep({roster,entryMethod}){
  const scrollToSection=useSectionScroll();
  const readyRef=useRef(null);
  const createdRef=useRef(null);
  const emailFailuresRef=useRef(null);
  const membersRef=useRef(null);
  const errorsRef=useRef(null);

  const{
    fileName,rows,results,resultsDryRun,recentlyMoved,recheckingRowIds,uploading,progress,
    validRows,groupedResults,displayErrors,pendingServerCheckRows,recheckReadyCount,orgName,
    movedNotice,createdLabel,createdDescription,attachedLabel,rowForResult,
    updateRow,removeRow,removeAllProblemRows,runUpload,recheckErrorRows,resetUpload,
  }=roster;

  const sectionRefs={ready:readyRef,created:createdRef,emailFailures:emailFailuresRef,members:membersRef,errors:errorsRef};
  // Chips only help once there is more than one section to jump between.
  const showJumpChips=[displayErrors.length,pendingServerCheckRows.length,groupedResults.created.length,groupedResults.emailFailures.length,groupedResults.duplicates.length].filter(n=>n>0).length>=2;
  const hasAnythingToShow=results.length>0||displayErrors.length>0||pendingServerCheckRows.length>0;

  return(
    <div style={{display:"flex",flexDirection:"column",gap:16,maxWidth:1000}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
        <div>
          <div style={{fontSize:16,fontWeight:800,color:C.ink}}>{fileName||"Roster file"}</div>
          <div style={{fontSize:12,color:C.sub,marginTop:4}}>
            {uploading?"Checking roster...":(
              <>{validRows.length} ready · <span style={{color:displayErrors.length>0?sc(20):C.sub,fontWeight:displayErrors.length>0?700:400}}>{displayErrors.length===1?"1 needs attention":`${displayErrors.length} need attention`}</span></>
            )}
          </div>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button onClick={resetUpload} disabled={uploading} style={{background:C.surface,color:C.ink,border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 13px",fontFamily:"inherit",fontWeight:600,cursor:uploading?"default":"pointer"}}>{entryMethod==="manual"?"Start over":"Upload more"}</button>
          <button onClick={()=>runUpload(false,validRows,false)} disabled={uploading||!validRows.length} style={{background:validRows.length&&!uploading?C.lime:C.bg,color:validRows.length&&!uploading?C.ink:C.muted,border:"none",borderRadius:8,padding:"9px 15px",fontFamily:"inherit",fontWeight:800,cursor:validRows.length&&!uploading?"pointer":"default"}}>
            {uploading?"Working...":"Create & assign users"}
          </button>
        </div>
      </div>

      {progress&&uploading&&<div style={{fontSize:12,color:C.sub}}>Batch {progress.batch} of {progress.total} · {progress.processed} processed</div>}

      {!uploading&&hasAnythingToShow&&(
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          {movedNotice&&(
            <div style={{background:C.limeXl,color:C.ink,border:`1px solid ${C.limeDim}`,borderRadius:C.radiusSm,padding:"10px 12px",fontSize:13,fontWeight:700}}>
              {movedNotice}
            </div>
          )}
          {showJumpChips&&(
            <RosterJumpChips
              displayErrorCount={displayErrors.length}
              pendingCount={pendingServerCheckRows.length}
              grouped={groupedResults}
              createdLabel={createdLabel}
              attachedLabel={attachedLabel}
              onJump={key=>scrollToSection(sectionRefs[key])}
            />
          )}

          {pendingServerCheckRows.length>0&&(
            <RosterReadyToImportSection ref={readyRef} rows={pendingServerCheckRows} onRemoveRow={removeRow}/>
          )}

          {groupedResults.created.length>0&&(
            <RosterCreatedSection
              ref={createdRef}
              results={groupedResults.created}
              rows={rows}
              label={createdLabel}
              description={createdDescription}
              recentlyMoved={recentlyMoved}
              rowForResult={rowForResult}
              onRemoveRow={removeRow}
            />
          )}

          {groupedResults.emailFailures.length>0&&(
            <RosterEmailFailuresSection
              ref={emailFailuresRef}
              results={groupedResults.emailFailures}
              rows={rows}
              rowForResult={rowForResult}
              onRemoveRow={removeRow}
            />
          )}

          {groupedResults.duplicates.length>0&&(
            <RosterDuplicatesSection
              ref={membersRef}
              results={groupedResults.duplicates}
              rows={rows}
              orgName={orgName}
              recentlyMoved={recentlyMoved}
              rowForResult={rowForResult}
              onRemoveRow={removeRow}
            />
          )}

          {displayErrors.length>0&&(
            <RosterErrorsSection
              ref={errorsRef}
              entries={displayErrors}
              dryRun={resultsDryRun}
              uploading={uploading}
              recheckReadyCount={recheckReadyCount}
              recheckingRowIds={recheckingRowIds}
              rowForResult={rowForResult}
              onUpdateRow={updateRow}
              onRemoveRow={removeRow}
              onRemoveAllProblems={removeAllProblemRows}
              onRecheck={recheckErrorRows}
            />
          )}
        </div>
      )}
    </div>
  );
}
