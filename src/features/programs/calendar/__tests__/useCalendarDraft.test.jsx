// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBlankDraft, serializeDraft } from "../calendarDraftModel";
import { useCalendarDraft } from "../useCalendarDraft";
import {
  createProgramBuilderDraft,
  getProgramBuilderDraft,
  listProgramBuilderDrafts,
  saveProgramBuilderDraft,
} from "../programBuilderService";

vi.mock("../programBuilderService", () => ({
  createProgramBuilderDraft: vi.fn(),
  getProgramBuilderDraft: vi.fn(),
  listProgramBuilderDrafts: vi.fn(),
  saveProgramBuilderDraft: vi.fn(),
}));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });
  return { promise, resolve, reject };
}

function renderHook() {
  let value;
  function Harness() {
    value = useCalendarDraft("org-1");
    return null;
  }

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<Harness />));
  return {
    get current() {
      return value;
    },
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("useCalendarDraft persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listProgramBuilderDrafts.mockResolvedValue([]);
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it("preserves an edit made while a save is in flight", async () => {
    const pendingSave = deferred();
    const initialPayload = serializeDraft(createBlankDraft("Saved title"));
    createProgramBuilderDraft.mockResolvedValue({ draft_id: "draft-1", version: 1 });
    saveProgramBuilderDraft.mockReturnValue(pendingSave.promise);

    const hook = renderHook();
    await settle();
    await act(async () => {
      hook.current.setDraft((draft) => ({ ...draft, name: "Saved title" }));
    });

    let savePromise;
    await act(async () => {
      savePromise = hook.current.save();
      await Promise.resolve();
    });
    expect(saveProgramBuilderDraft).toHaveBeenCalledTimes(1);

    await act(async () => {
      hook.current.setDraft((draft) => ({ ...draft, name: "Edited after save" }));
    });
    await act(async () => {
      pendingSave.resolve({
        draft_id: "draft-1",
        version: 2,
        draft_payload: initialPayload,
      });
      await savePromise;
    });

    expect(hook.current.draft.name).toBe("Edited after save");
    expect(hook.current.draftId).toBe("draft-1");
    expect(hook.current.version).toBe(2);
    expect(hook.current.isSaved).toBe(false);
    hook.unmount();
  });

  it("reuses a created draft after its first payload save fails", async () => {
    const payload = serializeDraft(createBlankDraft("Retry me"));
    createProgramBuilderDraft.mockResolvedValue({ draft_id: "draft-1", version: 1 });
    saveProgramBuilderDraft
      .mockRejectedValueOnce(new Error("temporary failure"))
      .mockResolvedValueOnce({
        draft_id: "draft-1",
        version: 2,
        draft_payload: payload,
      });

    const hook = renderHook();
    await settle();
    await act(async () => {
      hook.current.setDraft((draft) => ({ ...draft, name: "Retry me" }));
    });

    let failure;
    await act(async () => {
      try {
        await hook.current.save();
      } catch (error) {
        failure = error;
      }
    });
    expect(failure).toMatchObject({ message: "temporary failure" });
    expect(hook.current.draftId).toBe("draft-1");
    expect(hook.current.version).toBe(1);

    await act(async () => {
      await hook.current.save();
    });

    expect(createProgramBuilderDraft).toHaveBeenCalledTimes(1);
    expect(saveProgramBuilderDraft).toHaveBeenCalledTimes(2);
    expect(saveProgramBuilderDraft.mock.calls[1].slice(1, 3)).toEqual(["draft-1", 1]);
    expect(hook.current.draftId).toBe("draft-1");
    expect(hook.current.version).toBe(2);
    expect(hook.current.isSaved).toBe(true);
    hook.unmount();
  });
});
