import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBlankDraft, serializeDraft } from "./calendarDraftModel";
import { draftFingerprint } from "./draftFingerprint";
import {
  createProgramBuilderDraft,
  getProgramBuilderDraft,
  listProgramBuilderDrafts,
  saveProgramBuilderDraft,
} from "./programBuilderService";

const HISTORY_CAP = 50;

function isTextEditingTarget(target) {
  if (!target || typeof target !== "object") return false;
  const el = target;
  const tag = String(el.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return false;
}

/**
 * Owns the whole calendar draft lifecycle: create/load/save/restore, the
 * saved fingerprint, and undo/redo history. The view layer renders what this
 * returns and calls the actions — it holds no draft persistence logic of its own.
 */
export function useCalendarDraft(organizationId, initialDraftId) {
  const [draft, setDraftState] = useState(() => createBlankDraft("Untitled week"));
  const [draftId, setDraftId] = useState(null);
  const [version, setVersion] = useState(null);
  const [savedFingerprint, setSavedFingerprint] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);

  // Keep a ref so keyboard handler always sees the latest stacks/draft.
  const historyRef = useRef({ draft, past, future });
  historyRef.current = { draft, past, future };
  // A save can finish after the coach makes another edit. The async callback
  // must compare against the current draft, not its render-time closure.
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const currentFingerprint = useMemo(
    () => draftFingerprint(serializeDraft(draft)),
    [draft],
  );
  const isSaved =
    draftId != null &&
    version != null &&
    savedFingerprint != null &&
    savedFingerprint === currentFingerprint;

  const clearHistory = useCallback(() => {
    setPast([]);
    setFuture([]);
  }, []);

  const applyServerDraft = useCallback((row) => {
    const payload = row?.draft_payload ?? createBlankDraft("Untitled week");
    draftRef.current = payload;
    setDraftState(payload);
    setDraftId(row?.draft_id ?? null);
    setVersion(row?.version ?? null);
    setSavedFingerprint(draftFingerprint(serializeDraft(payload)));
    // Cannot undo across a save/restore boundary.
    setPast([]);
    setFuture([]);
  }, []);

  const applyServerMetadata = useCallback((row, fingerprint) => {
    setDraftId(row?.draft_id ?? null);
    setVersion(row?.version ?? null);
    setSavedFingerprint(fingerprint ?? null);
  }, []);

  const setDraft = useCallback((nextDraft) => {
    setDraftState((current) => {
      const resolved = typeof nextDraft === "function" ? nextDraft(current) : nextDraft;
      draftRef.current = resolved;
      setPast((prev) => {
        const stacked = [...prev, current];
        return stacked.length > HISTORY_CAP ? stacked.slice(-HISTORY_CAP) : stacked;
      });
      setFuture([]);
      return resolved;
    });
  }, []);

  const undo = useCallback(() => {
    const { draft: current, past: pastStack } = historyRef.current;
    if (!pastStack.length) return;
    const previous = pastStack[pastStack.length - 1];
    setPast(pastStack.slice(0, -1));
    setFuture((f) => [current, ...f].slice(0, HISTORY_CAP));
    draftRef.current = previous;
    setDraftState(previous);
  }, []);

  const redo = useCallback(() => {
    const { draft: current, future: futureStack } = historyRef.current;
    if (!futureStack.length) return;
    const next = futureStack[0];
    setFuture(futureStack.slice(1));
    setPast((p) => {
      const stacked = [...p, current];
      return stacked.length > HISTORY_CAP ? stacked.slice(-HISTORY_CAP) : stacked;
    });
    draftRef.current = next;
    setDraftState(next);
  }, []);

  const canUndo = past.length > 0;
  const canRedo = future.length > 0;

  useEffect(() => {
    function onKeyDown(e) {
      if (isTextEditingTarget(e.target)) return;
      const key = String(e.key || "").toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const listDrafts = useCallback(async () => {
    if (!organizationId) return [];
    return listProgramBuilderDrafts(organizationId);
  }, [organizationId]);

  const restore = useCallback(
    async (targetDraftId) => {
      if (!organizationId || !targetDraftId) return null;
      setLoading(true);
      setError(null);
      try {
        const row = await getProgramBuilderDraft(organizationId, targetDraftId);
        applyServerDraft(row);
        return row;
      } catch (e) {
        setError(e);
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [organizationId, applyServerDraft],
  );

  const save = useCallback(async () => {
    if (!organizationId) return null;
    setLoading(true);
    setError(null);
    try {
      const payload = serializeDraft(draft);
      const submittedFingerprint = draftFingerprint(payload);
      let result;
      if (!draftId) {
        const created = await createProgramBuilderDraft(organizationId, payload.name);
        // Creation is already committed before the first payload save. Keep its
        // identity even if that save fails, so retry updates this draft instead
        // of creating an orphaned duplicate.
        applyServerMetadata(created, null);
        result = await saveProgramBuilderDraft(
          organizationId,
          created.draft_id,
          created.version,
          payload,
        );
      } else {
        result = await saveProgramBuilderDraft(
          organizationId,
          draftId,
          version,
          payload,
        );
      }
      const resultPayload = result?.draft_payload ?? payload;
      const savedResultFingerprint = draftFingerprint(serializeDraft(resultPayload));
      if (draftFingerprint(serializeDraft(draftRef.current)) === submittedFingerprint) {
        applyServerDraft(result);
      } else {
        // Preserve edits made during the request, while recording the version
        // and fingerprint of the payload that actually reached the server.
        applyServerMetadata(result, savedResultFingerprint);
      }
      return result;
    } catch (e) {
      setError(e);
      throw e;
    } finally {
      setLoading(false);
    }
  }, [organizationId, draft, draftId, version, applyServerDraft, applyServerMetadata]);

  // Restore a specific draft when the dashboard asks for one; otherwise the
  // most recent editable draft (existing refresh-persistence behavior).
  useEffect(() => {
    let cancelled = false;
    async function restoreLatest() {
      if (!organizationId) return;
      setLoading(true);
      setError(null);
      try {
        if (initialDraftId) {
          const row = await getProgramBuilderDraft(organizationId, initialDraftId);
          if (!cancelled) applyServerDraft(row);
          return;
        }
        const drafts = await listProgramBuilderDrafts(organizationId);
        if (cancelled) return;
        const editable = (drafts || []).find((d) => d.status === "draft");
        if (!editable?.draft_id) {
          setDraftState(createBlankDraft("Untitled week"));
          setDraftId(null);
          setVersion(null);
          setSavedFingerprint(null);
          clearHistory();
          return;
        }
        const row = await getProgramBuilderDraft(organizationId, editable.draft_id);
        if (!cancelled) applyServerDraft(row);
      } catch (e) {
        if (!cancelled) setError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    restoreLatest();
    return () => {
      cancelled = true;
    };
  }, [organizationId, initialDraftId, applyServerDraft, clearHistory]);

  return {
    draft,
    draftId,
    version,
    isSaved,
    loading,
    error,
    save,
    restore,
    listDrafts,
    setDraft,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}
