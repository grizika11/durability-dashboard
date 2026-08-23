import { describe, expect, it } from "vitest";
import { rankExerciseMatches } from "../ProgramComponentLibrary";

const pushUpResults = [
  { movement_id: 1, name: "All Fours Push-Up Plus (full)" },
  { movement_id: 2, name: "Band Assisted Push-Up (low)" },
  { movement_id: 3, name: "Push-Up" },
  { movement_id: 4, name: "Push-Up (full)" },
  { movement_id: 5, name: "Push-Up w/ 3s Ecc (full)" },
  { movement_id: 6, name: "T Push-Up (full)" },
];

describe("rankExerciseMatches", () => {
  it("puts an exact exercise match before variants and other substring matches", () => {
    const ranked = rankExerciseMatches(pushUpResults, "push-up");

    expect(ranked.map((exercise) => exercise.name)).toEqual([
      "Push-Up",
      "Push-Up (full)",
      "Push-Up w/ 3s Ecc (full)",
      "All Fours Push-Up Plus (full)",
      "Band Assisted Push-Up (low)",
      "T Push-Up (full)",
    ]);
  });

  it("does not mutate or reorder the unfiltered library", () => {
    const ranked = rankExerciseMatches(pushUpResults, "   ");

    expect(ranked).toBe(pushUpResults);
    expect(ranked[0].name).toBe("All Fours Push-Up Plus (full)");
  });
});
