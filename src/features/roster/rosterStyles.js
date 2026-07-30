import { C } from "../../lib/theme";

// Shared field styling for every editable roster input (manual entry and the
// error editor), so the two entry paths stay visually identical.
export const rosterFieldInputStyle={
  width:"100%",
  padding:"8px 10px",
  border:`1px solid ${C.border}`,
  borderRadius:C.radiusSm,
  fontFamily:"inherit",
  fontSize:12,
  color:C.ink,
  background:C.surface,
  boxSizing:"border-box",
};
