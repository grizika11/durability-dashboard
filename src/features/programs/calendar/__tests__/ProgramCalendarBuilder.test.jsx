// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import {
  addComponentToDay,
  componentFromExercise,
  createBlankDraft,
} from "../calendarDraftModel";
import ProgramCalendarBuilder from "../ProgramCalendarBuilder";

const organization = { id: 42 };
const draftWithComponent = addComponentToDay(
  createBlankDraft("Test draft"),
  1,
  componentFromExercise({ movement_id: 1, name: "Squat" }),
);

const mockSave = vi.fn(async () => ({ draft_id: 10, version: 2 }));
const mockSetDraft = vi.fn();
let calendarProps;

vi.mock("../useCalendarDraft", () => ({
  useCalendarDraft: () => ({
    draft: draftWithComponent,
    draftId: 10,
    version: 2,
    isSaved: true,
    loading: false,
    error: null,
    save: mockSave,
    setDraft: mockSetDraft,
  }),
}));

vi.mock("../programBuilderService", () => ({
  getProgramBuilderComponents: vi.fn(async () => []),
  getProgramBuilderExercises: vi.fn(async () => []),
  getProgramBuilderWorkouts: vi.fn(async () => []),
  publishProgramDraft: vi.fn(async () => ({
    ok: true,
    program_id: 99,
    workout_count: 3,
    no_op: false,
  })),
}));

vi.mock("../../programService", () => ({
  listImportedPrograms: vi.fn(async () => []),
}));

vi.mock("../ProgramComponentLibrary", () => ({
  default: () => createElement("div", { "data-testid": "library" }),
}));

vi.mock("../ProgramCalendar", () => ({
  default: (props) => {
    calendarProps = props;
    return createElement("div", { "data-testid": "calendar" });
  },
}));

vi.mock("../LibraryDetailModal", () => ({
  default: () => null,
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

describe("ProgramCalendarBuilder publish success", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarProps = null;
  });

  it("keeps a coach-note patch when routing component edits into the draft model", () => {
    render(createElement(ProgramCalendarBuilder, { organization }));

    const instance = draftWithComponent.days[0].component_instances[0];
    calendarProps.onUpdateComponentItem(instance.instance_id, 0, {
      note: " Keep ribs down ",
    });

    expect(mockSetDraft).toHaveBeenCalledOnce();
    expect(mockSetDraft.mock.calls[0][0].days[0].component_instances[0].items[0].prescription.note)
      .toBe("Keep ribs down");
  });

  it("renders Assign to athletes button when onAssignProgram is provided and invokes it with program id", async () => {
    const onAssignProgram = vi.fn();
    const { container } = render(
      createElement(ProgramCalendarBuilder, {
        organization,
        onAssignProgram,
      }),
    );

    const publishButton = [...container.querySelectorAll("button")].find(
      (btn) => btn.textContent === "Publish",
    );
    expect(publishButton).toBeTruthy();

    await act(async () => {
      publishButton.click();
    });

    await act(async () => {
      await Promise.resolve();
    });

    const assignButton = [...container.querySelectorAll("button")].find(
      (btn) => btn.textContent === "Assign to athletes →",
    );
    expect(assignButton).toBeTruthy();
    expect(container.textContent).toContain("Published program #99");
    expect(container.textContent).not.toContain("Assign athletes from Assign Program");

    act(() => {
      assignButton.click();
    });
    expect(onAssignProgram).toHaveBeenCalledWith(99);
  });

  it("omits Assign to athletes button when onAssignProgram is not provided", async () => {
    const { container } = render(
      createElement(ProgramCalendarBuilder, { organization }),
    );

    const publishButton = [...container.querySelectorAll("button")].find(
      (btn) => btn.textContent === "Publish",
    );

    await act(async () => {
      publishButton.click();
    });

    await act(async () => {
      await Promise.resolve();
    });

    const assignButton = [...container.querySelectorAll("button")].find(
      (btn) => btn.textContent === "Assign to athletes →",
    );
    expect(assignButton).toBeUndefined();
    expect(container.textContent).toContain("Published program #99");
  });
});
