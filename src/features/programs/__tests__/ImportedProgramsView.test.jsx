// @vitest-environment jsdom
import { act } from "react";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  prepareTrueCoachImportDocument,
  importTrueCoachProgramBatch,
  listImportedPrograms,
} = vi.hoisted(() => ({
  prepareTrueCoachImportDocument: vi.fn(),
  importTrueCoachProgramBatch: vi.fn(),
  listImportedPrograms: vi.fn(),
  fetchImportedProgram: vi.fn(),
}));

vi.mock("../import/prepareTrueCoachImport", () => ({
  prepareTrueCoachImportDocument,
}));

vi.mock("../batchImportService", () => ({
  importTrueCoachProgramBatch,
}));

vi.mock("../programService", () => ({
  listImportedPrograms,
  fetchImportedProgram: vi.fn(),
  importTrueCoachProgram: vi.fn(),
}));

vi.mock("../builder/ProgramImportView", () => ({
  default: () => createElement("div", null, "detail"),
}));

import ImportedProgramsView from "../ImportedProgramsView";

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return { container, root };
}

describe("ImportedProgramsView bulk import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    listImportedPrograms.mockResolvedValue([]);
  });

  it("preflights the file and imports prepared entries as a batch", async () => {
    const prepared = {
      kind: "corpus",
      entries: [
        { sourceProgramId: "a", name: "A", canonical: { source: { program_id: "a" } }, warningCount: 0 },
        { sourceProgramId: "b", name: "B", canonical: { source: { program_id: "b" } }, warningCount: 0 },
      ],
      warningCount: 0,
      corpusReport: { complete: true },
    };
    prepareTrueCoachImportDocument.mockReturnValue(prepared);
    importTrueCoachProgramBatch.mockResolvedValue({
      ok: true,
      total: 2,
      completed: 2,
      created: 2,
      noOp: 0,
      results: [{ program_id: 1 }, { program_id: 2 }],
      failure: null,
    });

    const { container } = render(
      createElement(ImportedProgramsView, { organization: { id: "org-1" } }),
    );
    await act(async () => {});

    const input = container.querySelector("input[type='file']");
    const file = new File(
      [JSON.stringify({ programs: [{ id: "a" }, { id: "b" }] })],
      "corpus.json",
      { type: "application/json" },
    );
    await act(async () => {
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {});

    expect(prepareTrueCoachImportDocument).toHaveBeenCalledTimes(1);
    expect(prepareTrueCoachImportDocument.mock.calls[0][0]).toEqual({
      programs: [{ id: "a" }, { id: "b" }],
    });
    expect(importTrueCoachProgramBatch).toHaveBeenCalledWith(
      prepared.entries,
      "org-1",
      expect.objectContaining({ onProgress: expect.any(Function) }),
    );
    expect(container.textContent).toContain("Imported 2 programs: 2 created.");
  });
});
