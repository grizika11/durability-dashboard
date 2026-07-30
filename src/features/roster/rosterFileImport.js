import * as XLSX from "xlsx";
import {
  autoMapRosterColumns,
  buildRosterRows,
  detectRosterHeaderRow,
  validateRosterRows,
} from "../../lib/rosterParse";

// Reads a CSV/XLS/XLSX file into validated roster rows.
//
// There is no manual column-mapping UI: if `Email` plus a name column cannot be
// recognized this throws with an actionable message telling the admin to rename
// the spreadsheet headers. Callers surface `error.message` directly.
export async function parseRosterFile(file){
  const workbook=XLSX.read(await file.arrayBuffer(),{type:"array",raw:true});
  const sheet=workbook.Sheets[workbook.SheetNames[0]];
  const parsed=XLSX.utils.sheet_to_json(sheet,{header:1,defval:""});
  const nonEmpty=parsed.filter(row=>row.some(cell=>String(cell||"").trim()));
  if(!nonEmpty.length)throw new Error("No rows found in this file");
  const detectedIndex=detectRosterHeaderRow(nonEmpty);
  const detectedMapping=autoMapRosterColumns(nonEmpty[detectedIndex]||[]);
  const ready=detectedMapping.email!==""&&(detectedMapping.first_name!==""||detectedMapping.full_name!=="");
  if(!ready)throw new Error("Could not recognize Email and Full Name columns. Rename the spreadsheet headers and upload it again.");
  return validateRosterRows(buildRosterRows(nonEmpty,detectedIndex,detectedMapping));
}
