// Shared design tokens. `C` is the source of truth for application colors and
// radii; `sc`/`sf` map a 0-100 score to its foreground and tinted background.
// Pure values only — no React, no side effects — so any view can import them.
export const C = {
  bg:"#f5f5f2", surface:"#ffffff", border:"rgba(0,0,0,0.07)",
  lime:"#c8e64e", limeXl:"#eaf5a8", limeDim:"#b5d43b",
  ink:"#18181b", sub:"#71717a", muted:"#a1a1aa",
  // Library tier accents (Exercises / Blocks / Workouts) — darkened vs the
  // Figma Make mock so they stay clear on the light canvas.
  typeExercise:"#2563eb",
  typeBlock:"#7c3aed",
  typeWorkout:"#b45309",
  radius:"18px", radiusSm:"10px",
};
export const sc = s => s>=85?"#16a34a":s>=70?"#65a30d":s>=55?"#ca8a04":s>=40?"#ea580c":"#dc2626";
export const sf = s => sc(s)+"14";
