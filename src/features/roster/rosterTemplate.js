import { buildRosterTemplateCsv } from "../../lib/rosterParse";

// Offers the recognized-headers CSV template as a download. The object URL is
// revoked immediately after the synthetic click.
export function downloadRosterTemplate(){
  const csv=buildRosterTemplateCsv();
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download="durability-roster-template.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
