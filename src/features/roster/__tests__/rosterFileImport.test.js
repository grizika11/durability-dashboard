import { describe, expect, it } from "vitest";
import {
  MAX_ROSTER_FILE_BYTES,
  MAX_ROSTER_FILE_ROWS,
  parseRosterFile,
} from "../rosterFileImport";

function csvFile(contents, size = new TextEncoder().encode(contents).byteLength) {
  const bytes = new TextEncoder().encode(contents);
  return {
    name: "roster.csv",
    size,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe("parseRosterFile limits", () => {
  it("rejects an oversized file before reading its bytes", async () => {
    const file = {
      name: "too-large.xlsx",
      size: MAX_ROSTER_FILE_BYTES + 1,
      arrayBuffer: async () => {
        throw new Error("arrayBuffer should not be called");
      },
    };

    await expect(parseRosterFile(file)).rejects.toThrow("10 MB or smaller");
  });

  it("rejects files with more than the parsed row limit", async () => {
    const csv = [
      "Full Name,Email",
      ...Array.from(
        { length: MAX_ROSTER_FILE_ROWS },
        (_, index) => `Sample Athlete ${index},athlete-${index}@example.com`,
      ),
    ].join("\n");

    await expect(parseRosterFile(csvFile(csv))).rejects.toThrow("limited to 5,000 rows");
  });

  it("continues to parse a roster within both limits", async () => {
    await expect(parseRosterFile(csvFile([
      "Full Name,Email",
      "Sample Athlete,athlete@example.com",
    ].join("\n")))).resolves.toMatchObject([
      { full_name: "Sample Athlete", email: "athlete@example.com" },
    ]);
  });
});
