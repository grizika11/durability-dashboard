import * as XLSX from "xlsx";
import {
  autoMapRosterColumns,
  buildRosterRows,
  detectRosterHeaderRow,
  validateRosterRows,
} from "../../lib/rosterParse";

export const MAX_ROSTER_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ROSTER_FILE_ROWS = 5_000;

// Reads a CSV/XLS/XLSX file into validated roster rows.
//
// There is no manual column-mapping UI: if `Email` plus a name column cannot be
// recognized this throws with an actionable message telling the admin to rename
// the spreadsheet headers. Callers surface `error.message` directly.
export async function parseRosterFile(file){
  if(file.size>MAX_ROSTER_FILE_BYTES){
    throw new Error("Roster files must be 10 MB or smaller. Split the roster and upload the smaller files separately.");
  }
  const workbook=XLSX.read(await file.arrayBuffer(),{type:"array",raw:true});
  const sheet=workbook.Sheets[workbook.SheetNames[0]];
  if(!sheet)throw new Error("No worksheet found in this file");
  const parsed=XLSX.utils.sheet_to_json(sheet,{header:1,defval:""});
  if(parsed.length>MAX_ROSTER_FILE_ROWS){
    throw new Error("Roster files are limited to 5,000 rows. Split the roster and upload the smaller files separately.");
  }
  const nonEmpty=parsed.filter(row=>row.some(cell=>String(cell||"").trim()));
  if(!nonEmpty.length)throw new Error("No rows found in this file");
  const detectedIndex=detectRosterHeaderRow(nonEmpty);
  const detectedMapping=autoMapRosterColumns(nonEmpty[detectedIndex]||[]);
  const ready=detectedMapping.email!==""&&(detectedMapping.first_name!==""||detectedMapping.full_name!=="");
  if(!ready)throw new Error("Could not recognize Email and Full Name columns. Rename the spreadsheet headers and upload it again.");
  return validateRosterRows(buildRosterRows(nonEmpty,detectedIndex,detectedMapping));
}
