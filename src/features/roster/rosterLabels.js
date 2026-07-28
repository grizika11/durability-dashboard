// Roster copy: every user-facing label derived from a row, a result, or a
// grouped result set. Pure functions of data — no React, no state — so the
// wording lives in one reviewable place instead of inline in the views.

// Short status pill wording.
export function rosterReasonLabel(reason){
  const labels={
    invalid_email:"Invalid email",
    duplicate_in_file:"Duplicate in file",
    missing_name:"Missing name",
    invalid_role:"Invalid role",
    invalid_dob:"Invalid date of birth",
    account_in_other_organization:"Account belongs to another organization",
    name_mismatch:"Name mismatch",
    pending_recheck:"Ready to recheck",
    indeterminate_batch_transport_failure:"Indeterminate batch",
  };
  return labels[reason]||reason||"";
}

// Longer, actionable sentence shown above the error editor fields.
export function rosterErrorReasonLabel(reason,result={}){
  const labels={
    invalid_email:"Invalid email address",
    duplicate_in_file:"Remove one of the duplicate rows.",
    missing_name:"Enter a full name or what to call this person",
    invalid_role:"Role must be admin or user",
    invalid_dob:"Enter a valid date of birth that is not in the future",
    account_in_other_organization:"This account is already assigned to another organization.",
    pending_recheck:"Edited — recheck to update",
    indeterminate_batch_transport_failure:"Upload interrupted — re-run a dry check to see current state",
  };
  if(reason==="name_mismatch"){
    const existing=result.existing_name?` (${result.existing_name})`:"";
    return`Name doesn't match the existing account${existing}. Edit to match, then Recheck.`;
  }
  return labels[reason]||reason||"Something went wrong";
}

// Prefers the live row's name (the admin may have just edited it) and falls
// back to whatever name the server reported.
export function rosterResultDisplayName(result,previewRows){
  const preview=previewRows.find(r=>r.id===result.id);
  if(preview)return[preview.first_name,preview.last_name].filter(Boolean).join(" ");
  if(result.existing_name)return result.existing_name;
  if(result.roster_name)return result.roster_name;
  return"";
}

export function rosterDuplicateNote(result,orgName){
  if(result.status==="attached")return`Existing account — added to ${orgName}`;
  if(result.status==="would_attach")return`Existing account — will be added to ${orgName}`;
  if(result.status==="already_member")return"Already a member";
  return"";
}

export function rosterTeamOutcomeLabel(result){
  const labels={
    would_create_team:"Will create team",
    would_attach_team:"Will add to team",
    created_team:"Created team and added athlete",
    attached_team:"Added to team",
    error:"Team assignment needs attention",
  };
  if(!result.team_status)return"";
  const team=result.team_name?` · ${result.team_name}`:"";
  const reason=result.team_status==="error"&&result.team_reason?` (${result.team_reason})`:"";
  return`${labels[result.team_status]||result.team_status}${team}${reason}`;
}

// A results section can mix confirmed and dry-run rows (after a recheck merge),
// so its heading and blurb depend on which statuses are present.
export function rosterCreatedSectionLabel(grouped){
  return grouped.invited.length&&grouped.wouldCreate.length
    ?"Invited / will be invited"
    :grouped.wouldCreate.length?"Will be invited":"Invited";
}

export function rosterCreatedSectionDescription(grouped){
  return grouped.invited.length&&grouped.wouldCreate.length
    ?"Previously invited users remain listed. Dry-check rows will receive an invitation only after you confirm the import."
    :grouped.wouldCreate.length
      ?"Invitation emails will be sent only after you confirm the import."
      :"Invitation emails were sent with one-time codes.";
}

export function rosterAttachedSectionLabel(grouped){
  return grouped.attachedCompleted.length&&grouped.wouldAttach.length
    ?"Existing accounts attached / to attach"
    :grouped.wouldAttach.length?"Existing accounts to attach":"Existing accounts attached";
}

// Transient "N rows moved to …" confirmation after a recheck.
export function rosterMovedNotice(recentlyMoved){
  return recentlyMoved
    ?[
      recentlyMoved.createdCount&&`${recentlyMoved.createdCount} row${recentlyMoved.createdCount===1?"":"s"} moved to ${recentlyMoved.createdLabel}`,
      recentlyMoved.duplicateCount&&`${recentlyMoved.duplicateCount} row${recentlyMoved.duplicateCount===1?"":"s"} moved to Already in the system`,
    ].filter(Boolean).join(" · ")
    :"";
}
