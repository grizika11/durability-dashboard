import { describe, expect, it } from "vitest";
import {
  formatImportFailure,
  formatImportProgress,
  formatImportSuccess,
} from "../importOutcome";

describe("importOutcome", () => {
  it("formats in-flight progress", () => {
    expect(formatImportProgress(null)).toBe("Importing…");
    expect(formatImportProgress({ index: 0, total: 48 })).toBe("Importing 1 of 48…");
  });

  it("summarizes single-program created and already-imported results", () => {
    expect(formatImportSuccess({
      prepared: { kind: "single", warningCount: 0 },
      outcome: { created: 1, noOp: 0, completed: 1 },
    })).toBe("Program imported successfully.");

    expect(formatImportSuccess({
      prepared: { kind: "single", warningCount: 2 },
      outcome: { created: 0, noOp: 1, completed: 1 },
    })).toBe("Program already imported — opened existing copy. · 2 warnings.");
  });

  it("summarizes corpus created versus already-imported counts", () => {
    expect(formatImportSuccess({
      prepared: { kind: "corpus", warningCount: 37 },
      outcome: { created: 46, noOp: 2, completed: 48 },
    })).toBe("Imported 48 programs: 46 created, 2 already imported. 37 warnings.");
  });

  it("summarizes stop-on-first-failure with partial results", () => {
    expect(formatImportFailure({
      outcome: {
        completed: 12,
        total: 48,
        failure: {
          entry: { name: "ACL STRONG" },
          error: { message: "SOURCE_CONTENT_CHANGED" },
        },
      },
    })).toBe(
      "Imported 12 of 48 programs, then failed on ACL STRONG: SOURCE_CONTENT_CHANGED",
    );
  });
});
