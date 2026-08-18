// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import ProgramAssignView from "../ProgramAssignView";

const mockVm = {
  assignCopy: {
    title: "Assign Program",
    subtitle: "Assign any program with workouts to many athletes.",
    pickProgram: "Program",
    pickDate: "Day 1 date",
    pickAthletes: "Athletes",
    selectAll: "Select all",
    clearAll: "Clear",
    emptyPrograms: "No programs yet",
    emptyAthletes: "No athletes",
    loadingAthletes: "Loading athletes…",
    previewTitle: "Schedule preview",
    confirm: "Assign program",
    confirming: "Assigning…",
  },
  error: null,
  programId: "",
  setProgramId: vi.fn(),
  programs: [],
  loading: false,
  selectedProgram: null,
  startDate: "2026-08-18",
  setStartDate: vi.fn(),
  athleteList: [],
  selection: {},
  toggle: vi.fn(),
  selectAll: vi.fn(),
  clearAll: vi.fn(),
  selectedCount: 0,
  athletesLoading: false,
  athleteDisplayName: (a) => a?.first_name || "Athlete",
  schedulePreview: [],
  commit: vi.fn(),
  confirming: false,
  results: null,
  groupedResults: null,
};

vi.mock("../useProgramAssign", () => ({
  useProgramAssign: () => mockVm,
}));

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return { container, root };
}

describe("ProgramAssignView", () => {
  it("renders back button when onBack is provided and calls it on click", () => {
    const onBack = vi.fn();
    const { container } = render(
      createElement(ProgramAssignView, {
        organization: { id: 1 },
        athletes: [],
        onBack,
      }),
    );

    const backButton = [...container.querySelectorAll("button")].find((btn) =>
      btn.textContent?.includes("Back to Programs"),
    );
    expect(backButton).toBeTruthy();

    act(() => {
      backButton.click();
    });
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("omits back button when onBack is not provided", () => {
    const { container } = render(
      createElement(ProgramAssignView, {
        organization: { id: 1 },
        athletes: [],
      }),
    );

    const backButton = [...container.querySelectorAll("button")].find((btn) =>
      btn.textContent?.includes("Back to Programs"),
    );
    expect(backButton).toBeUndefined();
  });

  it("shows a partial-failure banner when assign returns an error", () => {
    mockVm.error = new Error("Some athletes could not be assigned");
    mockVm.results = {
      ok: false,
      results: [{ athlete_id: "a1", status: "USER_WORKOUT_GENERATION_MISMATCH" }],
    };

    const { container } = render(
      createElement(ProgramAssignView, {
        organization: { id: 1 },
        athletes: [],
      }),
    );

    expect(container.textContent).toContain("Some athletes could not be assigned");

    mockVm.error = null;
    mockVm.results = null;
  });
});
