/** Pure calendar draft model — no React, no Supabase. Format version 2 (C1). */

const FORMAT_VERSION = 2;
const DAY_COUNT = 7;
const TITLE_MAX = 120;

/** C2 — default prescription for a bare exercise drop. Scalar reps only. */
export const DEFAULT_EXERCISE_PRESCRIPTION = {
  raw: null,
  parse_status: "raw",
  sets: 3,
  target: { kind: "reps", value: 10, unit: null, nested: null },
  side: null,
  load: null,
  tempo: null,
  rest: { scope: "between_sets", seconds: 60 },
  cues: null,
  equipment_setup: null,
  unparsed_segments: [],
};

function newInstanceId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `inst-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneDraft(draft) {
  return structuredClone(draft);
}

function emptyDay(dayNumber) {
  return {
    day_number: dayNumber,
    workout_title: null,
    component_instances: [],
  };
}

function emptyOrigin(kind = null) {
  return {
    kind: kind ?? null,
    movement_block_id: null,
    program_id: null,
    program_workout_id: null,
  };
}

function dayIndex(draft, dayNumber) {
  const idx = draft.days.findIndex((d) => d.day_number === dayNumber);
  if (idx < 0) throw new Error(`Day ${dayNumber} not found`);
  return idx;
}

function clonePrescription(prescription) {
  return structuredClone(prescription ?? DEFAULT_EXERCISE_PRESCRIPTION);
}

function normalizeItems(items) {
  return (items || []).map((item, orderIndex) => ({
    movement_id: item.movement_id,
    movement_name: item.movement_name ?? null,
    order_index: orderIndex,
    prescription: clonePrescription(item.prescription),
  }));
}

function normalizeOrigin(origin) {
  const src = origin && typeof origin === "object" ? origin : {};
  return {
    kind: src.kind ?? null,
    movement_block_id: src.movement_block_id ?? null,
    program_id: src.program_id ?? null,
    program_workout_id: src.program_workout_id ?? null,
  };
}

function normalizeComponent(inst, position) {
  return {
    instance_id: inst.instance_id,
    position,
    component_type: inst.component_type,
    name: inst.name ?? null,
    description: inst.description ?? null,
    origin: normalizeOrigin(inst.origin),
    items: normalizeItems(inst.items),
  };
}

export function normalizeWorkoutTitle(title, dayNumber, hasComponents) {
  if (!hasComponents) return null;
  const trimmed = String(title ?? "").trim();
  if (!trimmed) return `Day ${dayNumber}`;
  return trimmed.length > TITLE_MAX ? trimmed.slice(0, TITLE_MAX) : trimmed;
}

export function createBlankDraft(name = "Untitled Program Draft") {
  return {
    format_version: FORMAT_VERSION,
    name: String(name ?? "").trim() || "Untitled Program Draft",
    days: Array.from({ length: DAY_COUNT }, (_, i) => emptyDay(i + 1)),
  };
}

/** Re-derive contiguous positions only — do not trim titles (edit state). */
export function normalizePositions(draft) {
  const next = cloneDraft(draft);
  for (const day of next.days) {
    day.component_instances = (day.component_instances || []).map((inst, i) =>
      normalizeComponent(inst, i + 1),
    );
  }
  return next;
}

export function serializeDraft(draft) {
  const normalized = normalizePositions(draft);
  return {
    format_version: FORMAT_VERSION,
    name: String(normalized.name ?? "").trim() || "Untitled Program Draft",
    days: Array.from({ length: DAY_COUNT }, (_, i) => {
      const dayNumber = i + 1;
      const src = normalized.days.find((d) => d.day_number === dayNumber) || emptyDay(dayNumber);
      const instances = (src.component_instances || []).map((inst, idx) =>
        normalizeComponent(inst, idx + 1),
      );
      return {
        day_number: dayNumber,
        workout_title: normalizeWorkoutTitle(src.workout_title, dayNumber, instances.length > 0),
        component_instances: instances,
      };
    }),
  };
}

export function validateDraft(draft) {
  const errors = [];
  if (!draft || typeof draft !== "object") {
    return { ok: false, errors: ["draft must be an object"] };
  }
  if (draft.format_version !== FORMAT_VERSION) {
    errors.push("format_version must be 2");
  }
  if (!Array.isArray(draft.days) || draft.days.length !== DAY_COUNT) {
    errors.push("days must contain exactly seven objects");
  } else {
    const ids = new Set();
    draft.days.forEach((day, i) => {
      if (day.day_number !== i + 1) errors.push(`day ${i + 1} has wrong day_number`);
      (day.component_instances || []).forEach((inst, j) => {
        if (!inst.instance_id) errors.push(`missing instance_id on day ${day.day_number}`);
        if (ids.has(inst.instance_id)) errors.push(`duplicate instance_id ${inst.instance_id}`);
        ids.add(inst.instance_id);
        if (inst.position !== j + 1) errors.push(`non-contiguous position on day ${day.day_number}`);
        if (!inst.component_type) {
          errors.push(`missing component_type on day ${day.day_number}`);
        }
        if (!Array.isArray(inst.items)) {
          errors.push(`items must be an array on day ${day.day_number}`);
        } else {
          inst.items.forEach((item, k) => {
            if (item.movement_id == null) {
              errors.push(`missing movement_id on day ${day.day_number} item ${k}`);
            }
            if (item.order_index !== k) {
              errors.push(`non-contiguous order_index on day ${day.day_number}`);
            }
          });
        }
      });
    });
  }
  return { ok: errors.length === 0, errors };
}

export function summarizeDraft(draft) {
  const serialized = serializeDraft(draft);
  const componentCount = serialized.days.reduce(
    (n, d) => n + d.component_instances.length,
    0,
  );
  const nonEmptyDays = serialized.days.filter((d) => d.component_instances.length > 0).length;
  return { componentCount, nonEmptyDays, dayCount: DAY_COUNT };
}

/** C1 constructor — bare exercise drop → single component with C2 prescription. */
export function componentFromExercise(exercise) {
  const movementId = exercise?.movement_id;
  const name = exercise?.name ?? "Exercise";
  return {
    instance_id: newInstanceId(),
    position: 0,
    component_type: "single",
    name,
    description: exercise?.description ?? null,
    origin: emptyOrigin("exercise"),
    items: [
      {
        movement_id: movementId,
        movement_name: name,
        order_index: 0,
        prescription: clonePrescription(DEFAULT_EXERCISE_PRESCRIPTION),
      },
    ],
  };
}

/** C1 constructor — block drop copies its items. */
export function componentFromBlock(block) {
  return {
    instance_id: newInstanceId(),
    position: 0,
    component_type: block?.component_type || "single",
    name: block?.component_name ?? block?.name ?? "Block",
    description: block?.description ?? null,
    origin: {
      kind: "block",
      movement_block_id: block?.movement_block_id ?? null,
      program_id: block?.source_program_id ?? block?.program_id ?? null,
      program_workout_id: block?.source_workout_id ?? block?.program_workout_id ?? null,
    },
    items: normalizeItems(block?.items || []),
  };
}

/**
 * C1 constructor — workout drop expands into N component instances
 * (one per constituent block) so the coach can tweak them individually.
 */
export function componentFromWorkout(workout) {
  const blocks = workout?.blocks || [];
  return blocks.map((block) => ({
    instance_id: newInstanceId(),
    position: 0,
    component_type: block?.component_type || "single",
    name: block?.name ?? "Block",
    description: block?.description ?? null,
    origin: {
      kind: "workout",
      movement_block_id: block?.movement_block_id ?? null,
      program_id: workout?.program_id ?? null,
      program_workout_id: workout?.program_workout_id ?? null,
    },
    items: normalizeItems(block?.items || []),
  }));
}

/**
 * Place one ready component instance onto a day.
 * @param {number} [insertAt] zero-based index; defaults to end
 */
export function addComponentToDay(draft, dayNumber, component, insertAt) {
  const next = cloneDraft(draft);
  const idx = dayIndex(next, dayNumber);
  const list = next.days[idx].component_instances || [];
  const placement = normalizeComponent(
    {
      ...component,
      instance_id: component.instance_id || newInstanceId(),
    },
    0,
  );
  const at = insertAt == null ? list.length : Math.max(0, Math.min(insertAt, list.length));
  list.splice(at, 0, placement);
  next.days[idx].component_instances = list;
  return normalizePositions(next);
}

/** Place multiple components (e.g. workout expansion) starting at insertAt. */
export function addComponentsToDay(draft, dayNumber, components, insertAt) {
  let next = draft;
  let at = insertAt;
  for (const component of components || []) {
    next = addComponentToDay(next, dayNumber, component, at);
    if (at != null) at += 1;
  }
  return next;
}

export function removeComponent(draft, instanceId) {
  const next = cloneDraft(draft);
  for (const day of next.days) {
    day.component_instances = (day.component_instances || []).filter(
      (inst) => inst.instance_id !== instanceId,
    );
  }
  return normalizePositions(next);
}

export function reorderWithinDay(draft, dayNumber, orderedInstanceIds) {
  const next = cloneDraft(draft);
  const idx = dayIndex(next, dayNumber);
  const byId = new Map(
    (next.days[idx].component_instances || []).map((inst) => [inst.instance_id, inst]),
  );
  next.days[idx].component_instances = orderedInstanceIds
    .map((id) => byId.get(id))
    .filter(Boolean);
  return normalizePositions(next);
}

export function moveComponent(draft, instanceId, toDayNumber, insertAt) {
  const next = cloneDraft(draft);
  let moving = null;
  for (const day of next.days) {
    const i = (day.component_instances || []).findIndex((inst) => inst.instance_id === instanceId);
    if (i >= 0) {
      moving = day.component_instances[i];
      day.component_instances.splice(i, 1);
      break;
    }
  }
  if (!moving) throw new Error(`instance ${instanceId} not found`);
  const idx = dayIndex(next, toDayNumber);
  const list = next.days[idx].component_instances || [];
  const at = insertAt == null ? list.length : Math.max(0, Math.min(insertAt, list.length));
  list.splice(at, 0, moving);
  next.days[idx].component_instances = list;
  return normalizePositions(next);
}

/** Preserve raw edit state — trim only in serializeDraft. */
export function setDayWorkoutTitle(draft, dayNumber, title) {
  const next = cloneDraft(draft);
  const idx = dayIndex(next, dayNumber);
  next.days[idx].workout_title = title;
  return next;
}

/** Preserve raw edit state — trim only in serializeDraft. */
export function setDraftName(draft, name) {
  const next = cloneDraft(draft);
  next.name = name;
  return next;
}

function findInstance(draft, instanceId) {
  for (const day of draft.days || []) {
    const inst = (day.component_instances || []).find((i) => i.instance_id === instanceId);
    if (inst) return inst;
  }
  return null;
}

/** True when the editor can safely round-trip this prescription as sets/reps/rest. */
export function isEditablePrescription(prescription) {
  if (!prescription || typeof prescription !== "object") return false;
  const target = prescription.target;
  if (!target || typeof target !== "object") return true; // empty target → editable default
  if (target.nested != null && target.nested !== undefined) return false;
  const kind = target.kind;
  if (kind != null && kind !== "reps" && kind !== "duration") return false;
  return true;
}

/**
 * Merge a patch into item.prescription. Does not mutate movement_id.
 * Patch keys: sets, reps, durationSeconds, restSeconds.
 *
 * Never silently switches target.kind — a reps patch on a duration item throws,
 * and vice versa. Coaches convert kinds only via an explicit future action.
 */
export function updateComponentItem(draft, instanceId, itemIndex, patch) {
  const next = cloneDraft(draft);
  const inst = findInstance(next, instanceId);
  if (!inst) throw new Error(`instance ${instanceId} not found`);
  const items = inst.items || [];
  if (itemIndex < 0 || itemIndex >= items.length) {
    throw new Error(`item index ${itemIndex} out of range`);
  }
  const item = items[itemIndex];
  if (!isEditablePrescription(item.prescription)) {
    throw new Error("prescription is not safely editable");
  }
  const prescription = clonePrescription(item.prescription || DEFAULT_EXERCISE_PRESCRIPTION);
  const existingKind = prescription.target?.kind ?? "reps";

  if (patch && Object.prototype.hasOwnProperty.call(patch, "sets")) {
    const sets = Number(patch.sets);
    if (!Number.isFinite(sets) || sets < 0) throw new Error("sets must be a number");
    prescription.sets = Math.trunc(sets);
  }

  if (patch && Object.prototype.hasOwnProperty.call(patch, "reps")) {
    if (existingKind === "duration") {
      throw new Error("cannot set reps on a duration prescription without converting kind");
    }
    const reps = Number(patch.reps);
    if (!Number.isFinite(reps) || reps < 0) throw new Error("reps must be a number");
    prescription.target = {
      kind: "reps",
      value: Math.trunc(reps),
      unit: null,
      nested: null,
    };
  }

  if (patch && Object.prototype.hasOwnProperty.call(patch, "durationSeconds")) {
    if (existingKind === "reps") {
      throw new Error("cannot set duration on a reps prescription without converting kind");
    }
    const seconds = Number(patch.durationSeconds);
    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new Error("durationSeconds must be a number");
    }
    prescription.target = {
      kind: "duration",
      value: Math.trunc(seconds),
      unit: "s",
      nested: null,
    };
  }

  if (patch && Object.prototype.hasOwnProperty.call(patch, "restSeconds")) {
    const rest = Number(patch.restSeconds);
    if (!Number.isFinite(rest) || rest < 0) throw new Error("restSeconds must be a number");
    prescription.rest = {
      scope: "between_sets",
      seconds: Math.trunc(rest),
    };
  }
  item.prescription = prescription;
  inst.items = normalizeItems(items);
  return normalizePositions(next);
}

export function updateComponentName(draft, instanceId, name) {
  const next = cloneDraft(draft);
  const inst = findInstance(next, instanceId);
  if (!inst) throw new Error(`instance ${instanceId} not found`);
  inst.name = name;
  return next;
}

export function removeComponentItem(draft, instanceId, itemIndex) {
  const next = cloneDraft(draft);
  const inst = findInstance(next, instanceId);
  if (!inst) throw new Error(`instance ${instanceId} not found`);
  const items = [...(inst.items || [])];
  if (itemIndex < 0 || itemIndex >= items.length) {
    throw new Error(`item index ${itemIndex} out of range`);
  }
  items.splice(itemIndex, 1);
  inst.items = normalizeItems(items);
  return normalizePositions(next);
}

export function reorderComponentItems(draft, instanceId, orderedIndices) {
  const next = cloneDraft(draft);
  const inst = findInstance(next, instanceId);
  if (!inst) throw new Error(`instance ${instanceId} not found`);
  const items = inst.items || [];
  const reordered = orderedIndices.map((i) => items[i]).filter(Boolean);
  if (reordered.length !== items.length) {
    throw new Error("orderedIndices must cover every item exactly once");
  }
  inst.items = normalizeItems(reordered);
  return normalizePositions(next);
}

export { FORMAT_VERSION, DAY_COUNT };
