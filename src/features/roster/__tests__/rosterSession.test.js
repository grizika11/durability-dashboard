import { describe, expect, it } from "vitest";
import {
  getRosterRowsPendingServerCheck,
  validateRosterRows,
} from "../../../lib/rosterParse";
import {
  initialRosterSession,
  rosterSessionReducer,
} from "../rosterSession";

function makeRow(overrides = {}) {
  return {
    id: "row-2",
    row: 2,
    email: "valid@example.com",
    first_name: "Valid",
    last_name: "Person",
    full_name: "Valid Person",
    role: "user",
    date_of_birth: "",
    grade: "",
    team: "",
    clientStatus: "valid",
    clientReason: null,
    ...overrides,
  };
}

function sessionWith(overrides = {}) {
  return { ...initialRosterSession, step: "results", ...overrides };
}

describe("rosterSessionReducer RECEIVE_RESULTS", () => {
  const row = makeRow();

  it("replaces results and stamps ids when merge is false", () => {
    const state = sessionWith({
      rows: [row],
      results: [{ id: "row-9", row: 9, email: "old@example.com", status: "invited" }],
    });
    const next = rosterSessionReducer(state, {
      type: "RECEIVE_RESULTS",
      results: [{ row: 2, email: row.email, status: "would_create" }],
      dryRun: true,
      merge: false,
      sourceRows: [row],
    });

    expect(next.results).toEqual([
      { id: "row-2", row: 2, email: row.email, status: "would_create" },
    ]);
    expect(next.resultsDryRun).toBe(true);
  });

  it("merges by id, keeping untouched results that share an email (Finding 4)", () => {
    const untouched = { id: "row-3", row: 3, email: "shared@example.com", status: "invited" };
    const state = sessionWith({
      rows: [row, makeRow({ id: "row-3", row: 3, email: "shared@example.com" })],
      results: [
        untouched,
        { id: "row-2", row: 2, email: row.email, status: "invalid" },
      ],
    });
    const next = rosterSessionReducer(state, {
      type: "RECEIVE_RESULTS",
      results: [{ row: 2, email: "shared@example.com", status: "invalid" }],
      dryRun: true,
      merge: true,
      sourceRows: [{ ...row, email: "shared@example.com" }],
    });

    expect(next.results).toEqual([
      untouched,
      { id: "row-2", row: 2, email: "shared@example.com", status: "invalid" },
    ]);
  });

  it("clears editedSinceCheck only on the rows the check touched", () => {
    const touched = makeRow({ editedSinceCheck: true });
    const other = makeRow({
      id: "row-3",
      row: 3,
      email: "other@example.com",
      editedSinceCheck: true,
    });
    const next = rosterSessionReducer(sessionWith({ rows: [touched, other] }), {
      type: "RECEIVE_RESULTS",
      results: [{ row: 2, email: touched.email, status: "would_create" }],
      dryRun: true,
      merge: true,
      sourceRows: [touched],
    });

    expect(next.rows.find((r) => r.id === "row-2").editedSinceCheck).toBe(false);
    expect(next.rows.find((r) => r.id === "row-3").editedSinceCheck).toBe(true);
  });
});

describe("rosterSessionReducer UPDATE_ROW", () => {
  it("marks the row edited, preserves its id, and revalidates", () => {
    const state = sessionWith({
      rows: [makeRow({ email: "bad", clientStatus: "invalid", clientReason: "invalid_email" })],
    });
    const next = rosterSessionReducer(state, {
      type: "UPDATE_ROW",
      id: "row-2",
      field: "email",
      value: "Fixed@Example.com",
    });

    expect(next.rows[0]).toMatchObject({
      id: "row-2",
      email: "fixed@example.com",
      editedSinceCheck: true,
      clientStatus: "valid",
    });
    expect(next.recentlyMoved).toBe(null);
  });

  it("re-derives name parts from an edited full name", () => {
    const next = rosterSessionReducer(sessionWith({ rows: [makeRow()] }), {
      type: "UPDATE_ROW",
      id: "row-2",
      field: "full_name",
      value: "Jordan Q Lee",
    });

    expect(next.rows[0]).toMatchObject({
      first_name: "Jordan",
      last_name: "Q Lee",
      full_name: "Jordan Q Lee",
    });
  });

  it("keeps an edited row matched to its result so it is not pending again (Finding 3)", () => {
    const row = makeRow();
    const state = sessionWith({
      rows: [row],
      results: [{ id: "row-2", row: 2, email: row.email, status: "invited" }],
    });
    const next = rosterSessionReducer(state, {
      type: "UPDATE_ROW",
      id: "row-2",
      field: "email",
      value: "changed@example.com",
    });

    expect(getRosterRowsPendingServerCheck(next.rows, next.results)).toEqual([]);
  });
});

describe("rosterSessionReducer REMOVE_ROW", () => {
  it("prunes the row's results by id even when emails collide", () => {
    const keep = { id: "row-3", row: 3, email: "shared@example.com", status: "invited" };
    const state = sessionWith({
      rows: [
        makeRow({ email: "shared@example.com" }),
        makeRow({ id: "row-3", row: 3, email: "shared@example.com" }),
      ],
      results: [
        { id: "row-2", row: 2, email: "shared@example.com", status: "invalid" },
        keep,
      ],
    });
    const next = rosterSessionReducer(state, { type: "REMOVE_ROW", id: "row-2" });

    expect(next.rows.map((r) => r.id)).toEqual(["row-3"]);
    expect(next.results).toEqual([keep]);
  });

  it("frees a duplicate twin back to ready when the other copy is removed", () => {
    const rows = validateRosterRows([
      makeRow(),
      makeRow({ id: "row-3", row: 3 }),
    ]).map((row) => (row.id === "row-3" ? { ...row, editedSinceCheck: true } : row));
    const state = sessionWith({ rows });
    const next = rosterSessionReducer(state, { type: "REMOVE_ROW", id: "row-2" });

    expect(next.rows[0]).toMatchObject({
      id: "row-3",
      clientStatus: "valid",
      editedSinceCheck: false,
    });
    expect(getRosterRowsPendingServerCheck(next.rows, next.results)).toHaveLength(1);
  });

  it("prunes rechecking and recently-moved references to the row", () => {
    const state = sessionWith({
      rows: [makeRow()],
      recheckingRowIds: ["row-2"],
      recentlyMoved: { createdIds: ["row-2"], duplicateIds: [], createdCount: 1, duplicateCount: 0, createdLabel: "Invited" },
    });
    const next = rosterSessionReducer(state, { type: "REMOVE_ROW", id: "row-2" });

    expect(next.recheckingRowIds).toEqual([]);
    expect(next.recentlyMoved.createdIds).toEqual([]);
  });
});

describe("rosterSessionReducer REMOVE_PROBLEM_ROWS", () => {
  it("removes problem rows and their results by id, plus orphan results", () => {
    const healthy = makeRow({ id: "row-4", row: 4, email: "healthy@example.com" });
    const state = sessionWith({
      rows: [
        makeRow({ email: "bad", clientStatus: "invalid", clientReason: "invalid_email" }),
        healthy,
      ],
      results: [
        { id: "row-2", row: 2, email: "bad", status: "invalid" },
        { id: "row-4", row: 4, email: healthy.email, status: "invited" },
        { id: "orphan-9-gone@example.com", row: 9, email: "gone@example.com", status: "error" },
      ],
      error: "something failed",
    });
    const next = rosterSessionReducer(state, {
      type: "REMOVE_PROBLEM_ROWS",
      rowIds: ["row-2"],
      orphanResultIds: ["orphan-9-gone@example.com"],
    });

    expect(next.rows.map((r) => r.id)).toEqual(["row-4"]);
    expect(next.results.map((r) => r.id)).toEqual(["row-4"]);
    expect(next.error).toBe("");
  });
});

describe("rosterSessionReducer session lifecycle", () => {
  it("RESET returns the initial state", () => {
    const dirty = sessionWith({ rows: [makeRow()], error: "x", fileName: "roster.csv" });

    expect(rosterSessionReducer(dirty, { type: "RESET" })).toEqual(initialRosterSession);
  });

  it("START_MANUAL seeds one blank manual row", () => {
    const next = rosterSessionReducer(sessionWith({ rows: [makeRow()] }), { type: "START_MANUAL" });

    expect(next).toMatchObject({ step: "manual", entryMethod: "manual", fileName: "Manual entries" });
    expect(next.rows).toHaveLength(1);
    expect(next.rows[0]).toMatchObject({ id: "manual-1", row: 1, role: "user" });
  });

  it("BEGIN_FILE clears prior session results but keeps nothing sticky", () => {
    const next = rosterSessionReducer(sessionWith({
      results: [{ id: "row-2", row: 2, email: "a@b.co", status: "invited" }],
      recheckingRowIds: ["row-2"],
      recentlyMoved: { createdIds: [], duplicateIds: [], createdCount: 0, duplicateCount: 0, createdLabel: "Invited" },
      error: "old",
    }), { type: "BEGIN_FILE" });

    expect(next).toMatchObject({
      entryMethod: "file",
      results: [],
      recheckingRowIds: [],
      recentlyMoved: null,
      error: "",
    });
  });

  it("ADD_MANUAL_ROW numbers past the highest existing row", () => {
    const state = sessionWith({ step: "manual", rows: [makeRow({ id: "manual-1", row: 1 }), makeRow({ id: "manual-4", row: 4 })] });
    const next = rosterSessionReducer(state, { type: "ADD_MANUAL_ROW" });

    expect(next.rows.at(-1)).toMatchObject({ id: "manual-5", row: 5 });
  });

  it("REMOVE_MANUAL_ROW keeps the last remaining row", () => {
    const state = sessionWith({ step: "manual", rows: [makeRow({ id: "manual-1", row: 1 })] });

    expect(rosterSessionReducer(state, { type: "REMOVE_MANUAL_ROW", id: "manual-1" }).rows).toHaveLength(1);
  });
});
