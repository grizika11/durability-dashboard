export function normalizeRosterHeader(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

const ROSTER_HEADER_ALIASES = {
  email: ["email", "emailaddress", "emailaddr"],
  first_name: ["firstname", "first", "givenname"],
  last_name: ["lastname", "last", "surname", "familyname"],
  full_name: [
    "fullname",
    "name",
    "athletename",
    "playername",
    "studentname",
    "membername",
    "participant",
  ],
  role: ["role", "accountrole"],
  date_of_birth: ["dob", "dateofbirth", "birthdate", "birthday", "born"],
  grade: ["grade", "class", "classyear", "year", "yearlevel", "gradelevel"],
  team: ["team", "teamname", "squad", "group", "roster"],
};

function isRosterHeader(header, field) {
  return ROSTER_HEADER_ALIASES[field].includes(header);
}

function isoDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

function excelSerialToIsoDate(serial) {
  if (!Number.isFinite(serial) || serial < 1) return "";
  const days = Math.floor(serial);
  const date = new Date(Date.UTC(1899, 11, 30 + days));
  return date.toISOString().slice(0, 10);
}

export function normalizeRosterDob(value) {
  if (typeof value === "number") return excelSerialToIsoDate(value);

  const input = String(value || "").trim();
  if (!input) return "";

  const isoMatch = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return isoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
  }

  const numericSerial = input.match(/^\d+(?:\.\d+)?$/);
  if (numericSerial && Number(input) >= 10_000) {
    return excelSerialToIsoDate(Number(input));
  }

  const numericMatch = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (numericMatch) {
    const shortYear = Number(numericMatch[3]);
    const year = numericMatch[3].length === 2
      ? (shortYear <= 29 ? 2000 + shortYear : 1900 + shortYear)
      : shortYear;
    return isoDate(year, Number(numericMatch[1]), Number(numericMatch[2]));
  }

  const monthNames = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10,
    october: 10, nov: 11, november: 11, dec: 12, december: 12,
  };
  const namedMatch = input.match(/^([a-zA-Z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (namedMatch) {
    const month = monthNames[namedMatch[1].toLowerCase()];
    return month ? isoDate(Number(namedMatch[3]), month, Number(namedMatch[2])) : "";
  }

  return "";
}

function normalizedRosterDobValue(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return normalizeRosterDob(value) || raw;
}

function isValidRosterIsoDob(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  return isoDate(Number(match[1]), Number(match[2]), Number(match[3])) === value;
}

export function splitRosterFullName(value) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (!name) return { first_name: "", last_name: "" };

  if (name.includes(",")) {
    const [last, first] = name.split(",").map((part) => part.trim());
    return {
      first_name: first || "",
      last_name: last || "",
    };
  }

  const parts = name.split(" ");
  return {
    first_name: parts[0] || "",
    last_name: parts.slice(1).join(" "),
  };
}

// Joins the stored name parts back into one display string. The inverse of
// splitRosterFullName for rows whose full_name was never captured.
export function rosterDisplayName(row) {
  return [row.first_name, row.last_name].map((part) => part?.trim()).filter(
    Boolean,
  ).join(" ");
}

// Case- and whitespace-insensitive name key, for comparing a roster name
// against an existing account name.
export function rosterNormalizeName(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

// Same normalization for team names, so a dry run can recognize a team it
// already decided to create.
export function rosterTeamNameKey(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
}

// `<input type="date">` only accepts a valid ISO date; anything else must render
// as empty so the original (bad) upload value stays visible elsewhere.
export function rosterDateValueForInput(value) {
  const normalized = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return "";
  const date = new Date(`${normalized}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== normalized
    ? ""
    : normalized;
}

export function detectRosterHeaderRow(rows) {
  let best = { index: 0, score: -1 };
  rows.slice(0, 10).forEach((row, index) => {
    const normalized = row.map(normalizeRosterHeader);
    const score = [
      normalized.some((header) =>
        isRosterHeader(header, "email")
      ),
      normalized.some((header) =>
        isRosterHeader(header, "first_name")
      ),
      normalized.some((header) =>
        isRosterHeader(header, "last_name")
      ),
      normalized.some((header) =>
        isRosterHeader(header, "full_name")
      ),
      normalized.some((header) => isRosterHeader(header, "role")),
      normalized.some((header) => isRosterHeader(header, "date_of_birth")),
      normalized.some((header) => isRosterHeader(header, "grade")),
      normalized.some((header) => isRosterHeader(header, "team")),
    ].filter(Boolean).length;
    if (score > best.score) best = { index, score };
  });
  return best.index;
}

export function autoMapRosterColumns(headers) {
  const mapping = {
    email: "",
    first_name: "",
    last_name: "",
    full_name: "",
    role: "",
    date_of_birth: "",
    grade: "",
    team: "",
  };

  headers.forEach((header, index) => {
    const normalized = normalizeRosterHeader(header);
    if (
      mapping.email === "" &&
      isRosterHeader(normalized, "email")
    ) {
      mapping.email = String(index);
    } else if (
      mapping.first_name === "" &&
      isRosterHeader(normalized, "first_name")
    ) {
      mapping.first_name = String(index);
    } else if (
      mapping.last_name === "" &&
      isRosterHeader(normalized, "last_name")
    ) {
      mapping.last_name = String(index);
    } else if (
      mapping.full_name === "" &&
      isRosterHeader(normalized, "full_name")
    ) {
      mapping.full_name = String(index);
    } else if (
      mapping.role === "" &&
      isRosterHeader(normalized, "role")
    ) {
      mapping.role = String(index);
    } else if (
      mapping.date_of_birth === "" &&
      isRosterHeader(normalized, "date_of_birth")
    ) {
      mapping.date_of_birth = String(index);
    } else if (
      mapping.grade === "" &&
      isRosterHeader(normalized, "grade")
    ) {
      mapping.grade = String(index);
    } else if (
      mapping.team === "" &&
      isRosterHeader(normalized, "team")
    ) {
      mapping.team = String(index);
    }
  });

  return mapping;
}

export function rosterCell(row, index) {
  if (index === "" || index == null) return "";
  return String(row[Number(index)] ?? "").trim();
}

export function buildManualRosterRow(values = {}, rowNumber = 1) {
  const fullName = String(values.full_name || "").trim().replace(/\s+/g, " ");
  const split = splitRosterFullName(fullName);

  return {
    id: values.id || `manual-${rowNumber}`,
    row: rowNumber,
    email: String(values.email || "").trim().toLowerCase(),
    first_name: split.first_name,
    last_name: split.last_name,
    full_name: fullName,
    role: String(values.role || "user").trim().toLowerCase(),
    date_of_birth: normalizedRosterDobValue(values.date_of_birth),
    grade: String(values.grade || "").trim().slice(0, 24),
    team: String(values.team || "").trim(),
  };
}

export function buildRosterTemplateCsv() {
  return [
    "Full Name,Email,Role,Team,Grade,DOB",
    '"Jordan Lee",jordan@example.com,user,Varsity,Junior,2008-05-14',
  ].join("\n");
}

export function buildRosterRows(
  rawRows,
  headerRowIndex,
  mapping,
  defaultRole = "user",
) {
  return rawRows.slice(headerRowIndex + 1)
    .map((row, index) => {
      const rowNumber = headerRowIndex + index + 2;
      let firstName = rosterCell(row, mapping.first_name);
      let lastName = rosterCell(row, mapping.last_name);
      const mappedFullName = rosterCell(row, mapping.full_name);
      const fullName = mappedFullName ||
        [firstName, lastName].filter(Boolean).join(" ");

      if (mappedFullName) {
        const split = splitRosterFullName(mappedFullName);
        firstName = firstName || split.first_name;
        lastName = lastName || split.last_name;
      }

      return {
        id: `row-${rowNumber}`,
        row: rowNumber,
        email: rosterCell(row, mapping.email).toLowerCase(),
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
        role: (rosterCell(row, mapping.role) || defaultRole || "user")
          .toLowerCase(),
        date_of_birth: normalizedRosterDobValue(
          mapping.date_of_birth === "" ? "" : row[Number(mapping.date_of_birth)],
        ),
        grade: rosterCell(row, mapping.grade).slice(0, 24),
        team: rosterCell(row, mapping.team),
      };
    })
    .filter((row) => row.email || row.first_name || row.last_name);
}


export function validateRosterRows(rows, existingResults = []) {
  const counts = {};
  rows.forEach((row) => {
    if (row.email) counts[row.email] = (counts[row.email] || 0) + 1;
  });

  const resultIdsByEmail = {};
  existingResults.forEach((result) => {
    if (!result.email) return;
    const email = String(result.email).trim().toLowerCase();
    if (!resultIdsByEmail[email]) resultIdsByEmail[email] = new Set();
    resultIdsByEmail[email].add(result.id);
  });

  return rows.map((row) => {
    let reason = null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      reason = "invalid_email";
    } else if (
      counts[row.email] > 1 ||
      [...(resultIdsByEmail[row.email] || [])].some(
        (resultId) => resultId !== row.id,
      )
    ) {
      reason = "duplicate_in_file";
    } else if (!row.first_name) {
      reason = "missing_name";
    } else if (row.role !== "admin" && row.role !== "user") {
      reason = "invalid_role";
    } else if (
      row.date_of_birth &&
      (!isValidRosterIsoDob(row.date_of_birth) ||
        row.date_of_birth > new Date().toISOString().slice(0, 10))
    ) {
      reason = "invalid_dob";
    }

    return {
      ...row,
      clientStatus: reason ? "invalid" : "valid",
      clientReason: reason,
    };
  });
}

// Stamp the stable client row `id` onto server results. Must be called with the
// rows that were sent on the wire for this response (not later-edited state),
// before the results enter React state. Downstream joins require `result.id`.
export function stampResultIds(results, rows) {
  const rowsByRowNumber = new Map(rows.map((row) => [row.row, row]));
  return results.map((result) => {
    if (result.id) return result;
    const row = rowsByRowNumber.get(result.row);
    return {
      ...result,
      id: row?.id ?? `orphan-${result.row}-${result.email}`,
    };
  });
}

export function rosterResultMatchesRow(result, row) {
  return result.id === row.id;
}

export function getRosterRowsPendingServerCheck(rows, results) {
  return rows.filter((row) =>
    row.clientStatus === "valid" &&
    !results.some((result) => rosterResultMatchesRow(result, row))
  );
}

const ROSTER_PREFLIGHT_ERROR_MESSAGES = {
  organization_not_allowed:
    "Roster uploads are not enabled for this organization.",
  roster_upload_not_configured:
    "Roster uploads are not configured for this environment.",
  rows_must_have_1_to_50_items:
    "Roster uploads must contain between 1 and 50 users per request.",
  invalid_organization_id: "The selected organization is invalid.",
  invalid_team_id: "The selected team is invalid.",
  team_not_in_organization:
    "The selected team does not belong to this organization.",
  unauthorized: "Your session has expired. Sign in and try again.",
  forbidden: "You do not have permission to upload this roster.",
};

async function rosterFunctionErrorCode(error) {
  const context = error?.context;
  if (!context || typeof context.json !== "function") return "";

  try {
    const response = typeof context.clone === "function"
      ? context.clone()
      : context;
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : "";
  } catch {
    return "";
  }
}

export async function classifyRosterUploadFailure(error, dryRun) {
  const code = await rosterFunctionErrorCode(error);
  const preflightMessage = ROSTER_PREFLIGHT_ERROR_MESSAGES[code];
  if (preflightMessage) {
    return {
      indeterminate: false,
      reason: code,
      message: preflightMessage,
    };
  }

  const message = error?.message || (dryRun ? "Dry run failed" : "");
  if (dryRun) {
    return {
      indeterminate: false,
      reason: code || message || "upload_failed",
      message: message || "Dry run failed",
    };
  }

  return {
    indeterminate: true,
    reason: "indeterminate_batch_transport_failure",
    message: "",
  };
}

export function groupRosterResults(results, _dryRun) {
  const invited = results.filter((result) => result.status === "invited");
  const wouldCreate = results.filter((result) => result.status === "would_create");
  const attachedCompleted = results.filter((result) =>
    result.status === "attached"
  );
  const wouldAttach = results.filter((result) =>
    result.status === "would_attach"
  );
  const errorStatuses = ["conflict", "invalid", "error"];
  const created = results.filter((result) =>
    result.status === "invited" || result.status === "would_create"
  );
  const attached = results.filter((result) =>
    result.status === "attached" || result.status === "would_attach"
  );
  const alreadyMembers = results.filter((result) =>
    result.status === "already_member"
  );

  return {
    created,
    invited,
    wouldCreate,
    attached,
    attachedCompleted,
    wouldAttach,
    alreadyMembers,
    duplicates: results.filter((result) =>
      result.status === "attached" ||
      result.status === "would_attach" ||
      result.status === "already_member"
    ),
    emailFailures: results.filter((result) =>
      result.status === "created_email_failed"
    ),
    errors: results.filter((result) => errorStatuses.includes(result.status)),
  };
}

export function mergeRosterResults(previous, incoming, sourceRows) {
  const touchedIds = new Set(sourceRows.map((row) => row.id));
  return [
    ...previous.filter((result) => !touchedIds.has(result.id)),
    ...incoming,
  ];
}
