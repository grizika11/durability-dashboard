import { describe, expect, it } from "vitest";
import {
  autoMapRosterColumns,
  buildManualRosterRow,
  buildRosterRows,
  buildRosterTemplateCsv,
  classifyRosterUploadFailure,
  detectRosterHeaderRow,
  getRosterRowsPendingServerCheck,
  groupRosterResults,
  mergeRosterResults,
  normalizeRosterDob,
  normalizeRosterHeader,
  rosterCell,
  rosterResultMatchesRow,
  splitRosterFullName,
  stampResultIds,
  validateRosterRows,
} from "../rosterParse";

describe("classifyRosterUploadFailure", () => {
  it("keeps preflight fence rejections determinate", async () => {
    const error = {
      message: "Edge Function returned a non-2xx status code",
      context: new Response(JSON.stringify({
        error: "organization_not_allowed",
      }), { status: 403 }),
    };

    await expect(classifyRosterUploadFailure(error, false)).resolves.toEqual({
      indeterminate: false,
      reason: "organization_not_allowed",
      message: "Roster uploads are not enabled for this organization.",
    });
  });

  it("keeps genuine live transport failures indeterminate", async () => {
    await expect(classifyRosterUploadFailure(
      new Error("Failed to send a request to the Edge Function"),
      false,
    )).resolves.toEqual({
      indeterminate: true,
      reason: "indeterminate_batch_transport_failure",
      message: "",
    });
  });

  it("reports dry-run failures without implying writes occurred", async () => {
    await expect(classifyRosterUploadFailure(
      new Error("Dry run unavailable"),
      true,
    )).resolves.toEqual({
      indeterminate: false,
      reason: "Dry run unavailable",
      message: "Dry run unavailable",
    });
  });
});

describe("splitRosterFullName", () => {
  it.each([
    ["Maria Guerrero Rodriguez", {
      first_name: "Maria",
      last_name: "Guerrero Rodriguez",
    }],
    ["Marcus de la Cruz", {
      first_name: "Marcus",
      last_name: "de la Cruz",
    }],
    ["Guerrero Rodriguez, Maria", {
      first_name: "Maria",
      last_name: "Guerrero Rodriguez",
    }],
    ["Cher", { first_name: "Cher", last_name: "" }],
    ["  Aung   San  ", { first_name: "Aung", last_name: "San" }],
    ["", { first_name: "", last_name: "" }],
  ])("splits %j", (value, expected) => {
    expect(splitRosterFullName(value)).toEqual(expected);
  });
});

describe("roster header detection", () => {
  it("normalizes punctuation and spacing", () => {
    expect(normalizeRosterHeader(" Email Address ")).toBe("emailaddress");
    expect(normalizeRosterHeader("Full-Name")).toBe("fullname");
  });

  it("finds headers after junk preamble rows", () => {
    expect(detectRosterHeaderRow([
      ["Durability roster export"],
      ["Generated for Test Org"],
      ["Full Name", "Email Address", "Account Role"],
      ["Aung San", "aung@example.com", "user"],
    ])).toBe(2);
  });

  it("maps aliases and ignores preferred-name columns", () => {
    expect(autoMapRosterColumns([
      "Player Name",
      "Email Address",
      "Account Role",
      "DOB",
      "Class Year",
      "Team Name",
      "Nickname",
    ])).toEqual({
      email: "1",
      first_name: "",
      last_name: "",
      full_name: "0",
      role: "2",
      date_of_birth: "3",
      grade: "4",
      team: "5",
    });
  });

  it("supports legacy first and last name columns", () => {
    expect(autoMapRosterColumns([
      "Given Name",
      "Family Name",
      "Email",
    ])).toEqual({
      email: "2",
      first_name: "0",
      last_name: "1",
      full_name: "",
      role: "",
      date_of_birth: "",
      grade: "",
      team: "",
    });
  });

  it("recognizes common real-world header aliases", () => {
    expect(autoMapRosterColumns([
      "Student Name",
      "Email Addr",
      "Birthday",
      "Grade Level",
      "Squad",
    ])).toMatchObject({
      full_name: "0",
      email: "1",
      date_of_birth: "2",
      grade: "3",
      team: "4",
    });
  });

  it("uses grade, DOB, and team headings when locating the header row", () => {
    expect(detectRosterHeaderRow([
      ["Durability roster export"],
      ["Student Name", "Email", "Grade", "DOB", "Team"],
      ["Jordan Lee", "jordan@example.com", "Junior", "5/14/08", "Varsity"],
    ])).toBe(1);
  });
});

describe("normalizeRosterDob", () => {
  it.each([
    ["5/14/08", "2008-05-14"],
    ["2008-05-14", "2008-05-14"],
    ["May 14 2008", "2008-05-14"],
    [39582, "2008-05-14"],
    ["not a date", ""],
    ["2024-02-31", ""],
  ])("normalizes %j", (value, expected) => {
    expect(normalizeRosterDob(value)).toBe(expected);
  });
});

describe("buildRosterRows", () => {
  it("preserves source row numbers, filters blanks, and defaults roles", () => {
    const rawRows = [
      ["Roster for Test Org"],
      ["Full Name", "Email", "Role"],
      ["Maria Guerrero Rodriguez", " MARIA@EXAMPLE.COM ", ""],
      ["", "", ""],
      ["Cher", "cher@example.com", "ADMIN"],
    ];
    const mapping = autoMapRosterColumns(rawRows[1]);

    expect(buildRosterRows(rawRows, 1, mapping)).toEqual([
      {
        id: "row-3",
        row: 3,
        email: "maria@example.com",
        first_name: "Maria",
        last_name: "Guerrero Rodriguez",
        full_name: "Maria Guerrero Rodriguez",
        role: "user",
        date_of_birth: "",
        grade: "",
        team: "",
      },
      {
        id: "row-5",
        row: 5,
        email: "cher@example.com",
        first_name: "Cher",
        last_name: "",
        full_name: "Cher",
        role: "admin",
        date_of_birth: "",
        grade: "",
        team: "",
      },
    ]);
  });

  it("builds full names from legacy name columns", () => {
    const rawRows = [
      ["First Name", "Last Name", "Email"],
      ["Aung", "San", "aung@example.com"],
    ];
    const mapping = autoMapRosterColumns(rawRows[0]);

    expect(buildRosterRows(rawRows, 0, mapping, "admin")[0]).toMatchObject({
      row: 2,
      first_name: "Aung",
      last_name: "San",
      full_name: "Aung San",
      role: "admin",
      date_of_birth: "",
      grade: "",
      team: "",
    });
  });

  it("retains an invalid DOB value so the error editor can show what was uploaded", () => {
    const rawRows = [
      ["Full Name", "Email", "DOB"],
      ["Jordan Lee", "jordan@example.com", "13/45/2008"],
    ];
    const [row] = buildRosterRows(rawRows, 0, autoMapRosterColumns(rawRows[0]));

    expect(row.date_of_birth).toBe("13/45/2008");
    expect(validateRosterRows([row])[0].clientReason).toBe("invalid_dob");
  });

  it("reads mapped cells safely", () => {
    expect(rosterCell([" A ", null], "0")).toBe("A");
    expect(rosterCell(["A"], "")).toBe("");
    expect(rosterCell(["A"], "4")).toBe("");
  });
});

describe("buildManualRosterRow", () => {
  it("normalizes manually entered roster fields", () => {
    expect(buildManualRosterRow({
      full_name: "  Guerrero Rodriguez,   Maria ",
      email: " MARIA@EXAMPLE.COM ",
      role: "ADMIN",
    }, 3)).toEqual({
      id: "manual-3",
      row: 3,
      email: "maria@example.com",
      first_name: "Maria",
      last_name: "Guerrero Rodriguez",
      full_name: "Guerrero Rodriguez, Maria",
      role: "admin",
      date_of_birth: "",
      grade: "",
      team: "",
    });
  });

  it("defaults a blank manual row to the user role", () => {
    expect(buildManualRosterRow({}, 1)).toMatchObject({
      id: "manual-1",
      row: 1,
      full_name: "",
      email: "",
      role: "user",
      date_of_birth: "",
      grade: "",
      team: "",
    });
  });
});

describe("buildRosterTemplateCsv", () => {
  it("uses headers recognized by the roster importer", () => {
    expect(buildRosterTemplateCsv()).toBe([
      "Full Name,Email,Role,Team,Grade,DOB",
      '\"Jordan Lee\",jordan@example.com,user,Varsity,Junior,2008-05-14',
    ].join("\n"));
  });
});

describe("validateRosterRows", () => {
  const validRow = {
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
  };

  it.each([
    [{ email: "not-an-email" }, "invalid_email"],
    [{ first_name: "" }, "missing_name"],
    [{ role: "coach" }, "invalid_role"],
    [{ date_of_birth: "not-a-date" }, "invalid_dob"],
    [{ date_of_birth: "2024-02-31" }, "invalid_dob"],
    [{ date_of_birth: "2999-01-01" }, "invalid_dob"],
  ])("reports invalid row fields", (override, reason) => {
    const [result] = validateRosterRows([{ ...validRow, ...override }]);
    expect(result).toMatchObject({
      clientStatus: "invalid",
      clientReason: reason,
    });
  });

  it("marks every repeated file email as a duplicate", () => {
    const rows = [
      validRow,
      { ...validRow, id: "row-3", row: 3 },
    ];

    expect(validateRosterRows(rows).map((row) => row.clientReason)).toEqual([
      "duplicate_in_file",
      "duplicate_in_file",
    ]);
  });

  it("detects an email belonging to another person's existing result", () => {
    const [result] = validateRosterRows([validRow], [{
      id: "row-9",
      row: 9,
      email: "VALID@EXAMPLE.COM",
      status: "would_create",
    }]);

    expect(result.clientReason).toBe("duplicate_in_file");
  });

  it("flags a different person's result even at the same row number", () => {
    const [result] = validateRosterRows([validRow], [{
      id: "manual-9",
      row: 2,
      email: "valid@example.com",
      status: "would_create",
    }]);

    expect(result.clientReason).toBe("duplicate_in_file");
  });

  it("does not collide with the same row's existing result", () => {
    const [result] = validateRosterRows([validRow], [{
      id: "row-2",
      row: 2,
      email: "valid@example.com",
      status: "would_create",
    }]);

    expect(result).toMatchObject({
      clientStatus: "valid",
      clientReason: null,
    });
  });
});

describe("roster review row identity", () => {
  const validRow = {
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
  };

  it("shows a duplicate survivor as pending a server check", () => {
    const duplicateRows = validateRosterRows([
      { ...validRow, id: "row-2", row: 2 },
      { ...validRow, id: "row-3", row: 3 },
    ]);
    const survivingRows = validateRosterRows(
      duplicateRows.filter((row) => row.id === "row-2"),
    );

    expect(getRosterRowsPendingServerCheck(survivingRows, [])).toEqual(
      survivingRows,
    );
  });

  it("matches cached results by stable id, not row number or email", () => {
    const row = {
      ...validRow,
      id: "row-2",
      row: 2,
      clientStatus: "valid",
      clientReason: null,
    };
    const otherPersonResults = [{
      id: "row-9",
      row: 2,
      email: "other@example.com",
    }, {
      id: "row-9",
      row: 9,
      email: row.email,
    }];

    expect(rosterResultMatchesRow(otherPersonResults[0], row)).toBe(false);
    expect(rosterResultMatchesRow(otherPersonResults[1], row)).toBe(false);
    expect(getRosterRowsPendingServerCheck([row], otherPersonResults)).toEqual([
      row,
    ]);
    expect(rosterResultMatchesRow({
      id: row.id,
      row: 9,
      email: "renamed@example.com",
    }, row)).toBe(true);
  });

  it("keeps an edited row matched to its result so it is not pending again (Finding 3)", () => {
    const invited = {
      ...validRow,
      clientStatus: "valid",
      clientReason: null,
    };
    const results = stampResultIds(
      [{ row: 2, email: invited.email, status: "invited" }],
      [invited],
    );
    const edited = { ...invited, email: "changed@example.com" };

    expect(getRosterRowsPendingServerCheck([edited], results)).toEqual([]);
  });
});

describe("stampResultIds", () => {
  const sentRows = [
    { id: "row-2", row: 2, email: "a@example.com" },
    { id: "manual-3", row: 3, email: "b@example.com" },
  ];

  it("stamps each result with the id of the sent row it came from", () => {
    const stamped = stampResultIds([
      { row: 2, email: "a@example.com", status: "invited" },
      { row: 3, email: "b@example.com", status: "error" },
    ], sentRows);

    expect(stamped.map((result) => result.id)).toEqual(["row-2", "manual-3"]);
  });

  it("leaves an existing id untouched", () => {
    const stamped = stampResultIds([
      { id: "row-99", row: 2, email: "a@example.com" },
    ], sentRows);

    expect(stamped[0].id).toBe("row-99");
  });

  it("falls back to an orphan id when no sent row matches", () => {
    const stamped = stampResultIds([
      { row: 8, email: "ghost@example.com", status: "error" },
    ], sentRows);

    expect(stamped[0].id).toBe("orphan-8-ghost@example.com");
  });
});

describe("roster result grouping", () => {
  const results = [
    { row: 2, email: "new@example.com", status: "invited" },
    { row: 3, email: "failed@example.com", status: "created_email_failed" },
    { row: 4, email: "attached@example.com", status: "attached" },
    { row: 5, email: "member@example.com", status: "already_member" },
    { row: 6, email: "invalid@example.com", status: "invalid" },
  ];

  it("separates invitations, attachments, members, and email failures", () => {
    const grouped = groupRosterResults(results, false);

    expect(grouped.created.map((result) => result.row)).toEqual([2]);
    expect(grouped.emailFailures.map((result) => result.row)).toEqual([3]);
    expect(grouped.attached.map((result) => result.row)).toEqual([4]);
    expect(grouped.alreadyMembers.map((result) => result.row)).toEqual([5]);
    expect(grouped.errors.map((result) => result.row)).toEqual([6]);
  });

  it("keeps dry-run copy separate from sent invitations", () => {
    const grouped = groupRosterResults([
      { row: 2, status: "would_create" },
      { row: 3, status: "would_attach" },
    ], true);

    expect(grouped.created).toHaveLength(1);
    expect(grouped.attached).toHaveLength(1);
    expect(grouped.emailFailures).toHaveLength(0);
  });

  it("groups merged real-import and dry-recheck outcomes by status", () => {
    const previous = [
      { id: "row-2", row: 2, email: "alice@example.com", status: "invited" },
      { id: "row-3", row: 3, email: "attached@example.com", status: "attached" },
      { id: "row-4", row: 4, email: "mail-failed@example.com", status: "created_email_failed" },
      { id: "row-5", row: 5, email: "bob@example.com", status: "invalid" },
    ];
    const incoming = [
      { id: "row-5", row: 5, email: "bob@example.com", status: "would_create" },
    ];
    const merged = mergeRosterResults(previous, incoming, [{
      id: "row-5",
      row: 5,
      email: "bob@example.com",
    }]);
    const grouped = groupRosterResults(merged, true);

    expect(grouped.created.map((result) => result.email)).toEqual([
      "alice@example.com",
      "bob@example.com",
    ]);
    expect(grouped.invited.map((result) => result.email)).toEqual([
      "alice@example.com",
    ]);
    expect(grouped.wouldCreate.map((result) => result.email)).toEqual([
      "bob@example.com",
    ]);
    expect(grouped.attached.map((result) => result.email)).toEqual([
      "attached@example.com",
    ]);
    expect(grouped.emailFailures.map((result) => result.email)).toEqual([
      "mail-failed@example.com",
    ]);
  });
});

describe("mergeRosterResults", () => {
  it("preserves completed real-import outcomes while replacing rechecked rows", () => {
    const previous = [
      { id: "row-2", row: 2, email: "invited@example.com", status: "invited" },
      { id: "row-3", row: 3, email: "mail-failed@example.com", status: "created_email_failed" },
      { id: "row-4", row: 4, email: "fixed@example.com", status: "invalid" },
    ];
    const incoming = [
      { id: "row-4", row: 4, email: "fixed@example.com", status: "would_create" },
    ];

    expect(mergeRosterResults(previous, incoming, [{
      id: "row-4",
      row: 4,
      email: "fixed@example.com",
    }])).toEqual([
      previous[0],
      previous[1],
      incoming[0],
    ]);
  });

  it("keeps an untouched row's result when a rechecked row shares its email (Finding 4)", () => {
    const previous = [
      { id: "row-2", row: 2, email: "shared@example.com", status: "invited" },
      { id: "row-3", row: 3, email: "other@example.com", status: "invalid" },
    ];
    const incoming = [
      { id: "row-3", row: 3, email: "shared@example.com", status: "invalid" },
    ];

    expect(mergeRosterResults(previous, incoming, [{
      id: "row-3",
      row: 3,
      email: "shared@example.com",
    }])).toEqual([
      previous[0],
      incoming[0],
    ]);
  });
});
