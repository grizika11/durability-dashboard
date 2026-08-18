import { C } from "../../lib/theme";

/** Shared field styling for program builder / assign inputs. */
export const fieldInputStyle = {
  width: "100%",
  padding: "8px 10px",
  border: `1px solid ${C.border}`,
  borderRadius: C.radiusSm,
  fontFamily: "inherit",
  fontSize: 12,
  color: C.ink,
  background: C.surface,
  boxSizing: "border-box",
};

export const primaryButtonStyle = {
  padding: "8px 14px",
  border: "none",
  borderRadius: C.radiusSm,
  fontFamily: "inherit",
  fontSize: 13,
  fontWeight: 600,
  color: C.ink,
  background: C.lime,
  cursor: "pointer",
};

export const secondaryButtonStyle = {
  padding: "8px 14px",
  border: `1px solid ${C.border}`,
  borderRadius: C.radiusSm,
  fontFamily: "inherit",
  fontSize: 13,
  fontWeight: 500,
  color: C.ink,
  background: C.surface,
  cursor: "pointer",
};

export const iconButtonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 32,
  height: 32,
  padding: 0,
  border: `1px solid ${C.border}`,
  borderRadius: C.radiusSm,
  fontFamily: "inherit",
  color: C.sub,
  background: C.surface,
  cursor: "pointer",
};

export const cardStyle = {
  background: C.surface,
  border: `1px solid ${C.border}`,
  borderRadius: C.radius,
  boxSizing: "border-box",
};
