import {
  buildManualRosterRow,
  mergeRosterResults,
  rosterResultMatchesRow,
  splitRosterFullName,
  stampResultIds,
  validateRosterRows,
} from "../../lib/rosterParse";

// Roster session state. One identity rule: a person is a row `id`, assigned at
// construction and never rewritten. Results are stamped with the sending row's
// `id` before they enter this state (RECEIVE_RESULTS re-stamps defensively),
// so every result↔row join is `result.id === row.id`. `row.editedSinceCheck`
// replaces the old sticky errorRowIds/editedErrorRowIds arrays: it is set on
// UPDATE_ROW and cleared for the rows a check actually touched.
// UI-ephemeral state (drag hover, upload progress, scroll refs) stays in the
// component.
export const initialRosterSession = {
  step: "pick",
  entryMethod: null,
  fileName: "",
  rows: [],
  results: [],
  resultsDryRun: true,
  error: "",
  recentlyMoved: null,
  recheckingRowIds: [],
};

function clearEditedWhenFreed(rows, previousRows) {
  return rows.map((row) => {
    if (!row.editedSinceCheck || row.clientStatus !== "valid") return row;
    const previous = previousRows.find((p) => p.id === row.id);
    if (previous?.clientReason !== "duplicate_in_file") return row;
    return { ...row, editedSinceCheck: false };
  });
}

export function rosterSessionReducer(state, action) {
  switch (action.type) {
    case "RESET":
      return initialRosterSession;

    case "BEGIN_FILE":
      return {
        ...state,
        entryMethod: "file",
        results: [],
        recheckingRowIds: [],
        recentlyMoved: null,
        error: "",
      };

    case "FILE_READY":
      return {
        ...state,
        fileName: action.fileName,
        rows: action.rows,
        step: "results",
      };

    case "START_MANUAL":
      return {
        ...initialRosterSession,
        step: "manual",
        entryMethod: "manual",
        fileName: "Manual entries",
        rows: [buildManualRosterRow({}, 1)],
      };

    case "UPDATE_MANUAL_ROW":
      return {
        ...state,
        rows: state.rows.map((row) =>
          row.id === action.id ? { ...row, [action.field]: action.value } : row
        ),
      };

    case "ADD_MANUAL_ROW": {
      const rowNumber = Math.max(0, ...state.rows.map((row) => row.row)) + 1;
      return {
        ...state,
        rows: [...state.rows, buildManualRosterRow({}, rowNumber)],
      };
    }

    case "REMOVE_MANUAL_ROW":
      return state.rows.length === 1 ? state : {
        ...state,
        rows: state.rows.filter((row) => row.id !== action.id),
      };

    case "SET_ROWS":
      return {
        ...state,
        rows: action.rows,
        step: action.step ?? state.step,
        error: "",
      };

    case "SET_ERROR":
      return { ...state, error: action.message };

    case "BEGIN_UPLOAD":
      return {
        ...state,
        error: "",
        resultsDryRun: action.dryRun,
        step: "results",
      };

    case "RECEIVE_RESULTS": {
      const stamped = stampResultIds(action.results, action.sourceRows);
      const results = action.merge
        ? mergeRosterResults(state.results, stamped, action.sourceRows)
        : [...stamped];
      const touchedIds = new Set(action.sourceRows.map((row) => row.id));
      const rows = validateRosterRows(state.rows, results).map((row) =>
        row.editedSinceCheck && touchedIds.has(row.id)
          ? { ...row, editedSinceCheck: false }
          : row
      );
      return { ...state, results, resultsDryRun: action.dryRun, rows };
    }

    case "UPDATE_ROW": {
      const rows = validateRosterRows(state.rows.map((row) => {
        if (row.id !== action.id) return row;
        const next = {
          ...row,
          [action.field]: action.field === "email"
            ? action.value.toLowerCase()
            : action.value,
          editedSinceCheck: true,
        };
        if (action.field === "full_name") {
          const split = splitRosterFullName(next.full_name);
          next.first_name = split.first_name;
          next.last_name = split.last_name;
        }
        return next;
      }), state.results);
      return { ...state, rows, recentlyMoved: null };
    }

    case "REMOVE_ROW": {
      const target = state.rows.find((row) => row.id === action.id);
      if (!target) return state;
      const results = state.results.filter((result) =>
        !rosterResultMatchesRow(result, target)
      );
      const rows = clearEditedWhenFreed(
        validateRosterRows(
          state.rows.filter((row) => row.id !== action.id),
          results,
        ),
        state.rows,
      );
      return {
        ...state,
        rows,
        results,
        recheckingRowIds: state.recheckingRowIds.filter((id) =>
          id !== action.id
        ),
        recentlyMoved: state.recentlyMoved
          ? {
            ...state.recentlyMoved,
            createdIds: state.recentlyMoved.createdIds.filter((id) =>
              id !== action.id
            ),
            duplicateIds: state.recentlyMoved.duplicateIds.filter((id) =>
              id !== action.id
            ),
          }
          : null,
      };
    }

    case "REMOVE_PROBLEM_ROWS": {
      const rowIds = new Set(action.rowIds);
      const resultIds = new Set([...action.rowIds, ...action.orphanResultIds]);
      const results = state.results.filter((result) =>
        !resultIds.has(result.id)
      );
      const rows = clearEditedWhenFreed(
        validateRosterRows(
          state.rows.filter((row) => !rowIds.has(row.id)),
          results,
        ),
        state.rows,
      );
      return {
        ...state,
        rows,
        results,
        recheckingRowIds: state.recheckingRowIds.filter((id) =>
          !rowIds.has(id)
        ),
        recentlyMoved: null,
        error: "",
      };
    }

    case "SET_RECHECKING":
      return { ...state, recheckingRowIds: action.ids };

    case "SET_RECENTLY_MOVED":
      return { ...state, recentlyMoved: action.value };

    default:
      return state;
  }
}
