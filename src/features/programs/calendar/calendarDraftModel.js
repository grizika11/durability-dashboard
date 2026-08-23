/** Pure calendar draft model — no React, no Supabase. Format version 2 (C1). */

const FORMAT_VERSION = 2;
const DAY_COUNT = 7;
const MAX_WEEK_COUNT = 12;
const MAX_DAY_COUNT = DAY_COUNT * MAX_WEEK_COUNT;
const TITLE_MAX = 120;
const NOTE_MAX = 500;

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
    group_id: inst.group_id ?? null,
    group_label: inst.group_label ?? null,
    items: normalizeItems(inst.items),
  };
}

export function normalizeWorkoutTitle(title, dayNumber, hasComponents, totalDays = DAY_COUNT) {
  if (!hasComponents) return null;
  const trimmed = String(title ?? "").trim();
  if (!trimmed) {
    // Mirrors the backend default: week-qualified for multi-week drafts.
    if (totalDays > DAY_COUNT) {
      return `Week ${weekNumberOfDay(dayNumber)} · Day ${dayInWeek(dayNumber)}`;
    }
    return `Day ${dayNumber}`;
  }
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
  const dayCount =
    Array.isArray(normalized.days) && normalized.days.length > 0
      ? normalized.days.length
      : DAY_COUNT;
  return {
    format_version: FORMAT_VERSION,
    name: String(normalized.name ?? "").trim() || "Untitled Program Draft",
    days: Array.from({ length: dayCount }, (_, i) => {
      const dayNumber = i + 1;
      const src = normalized.days.find((d) => d.day_number === dayNumber) || emptyDay(dayNumber);
      const instances = (src.component_instances || []).map((inst, idx) =>
        normalizeComponent(inst, idx + 1),
      );
      return {
        day_number: dayNumber,
        workout_title: normalizeWorkoutTitle(
          src.workout_title,
          dayNumber,
          instances.length > 0,
          dayCount,
        ),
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
  if (
    !Array.isArray(draft.days) ||
    draft.days.length % DAY_COUNT !== 0 ||
    draft.days.length < DAY_COUNT ||
    draft.days.length > MAX_DAY_COUNT
  ) {
    errors.push("days must contain a multiple of 7 objects between 7 and 84");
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
  const dayCount = serialized.days.length;
  return {
    componentCount,
    nonEmptyDays,
    dayCount,
    weekCount: dayCount / DAY_COUNT,
  };
}

export function weekCount(draft) {
  return (draft?.days?.length ?? 0) / DAY_COUNT;
}

export function weekNumberOfDay(dayNumber) {
  return Math.ceil(dayNumber / DAY_COUNT);
}

export function dayInWeek(dayNumber) {
  return ((dayNumber - 1) % DAY_COUNT) + 1;
}

function assertCanAddWeek(draft) {
  if (weekCount(draft) >= MAX_WEEK_COUNT) {
    throw new Error("programs are capped at 12 weeks");
  }
}

function renumberDays(draft) {
  draft.days.forEach((day, i) => {
    day.day_number = i + 1;
  });
  return draft;
}

/** Append 7 empty days. Throws if the draft already has 12 weeks. */
export function addWeek(draft) {
  const next = cloneDraft(draft);
  assertCanAddWeek(next);
  const start = next.days.length;
  for (let i = 0; i < DAY_COUNT; i += 1) {
    next.days.push(emptyDay(start + i + 1));
  }
  return normalizePositions(renumberDays(next));
}

function copyWeekDays(days) {
  const groupMap = new Map();
  return days.map((day) => ({
    day_number: day.day_number,
    workout_title: day.workout_title,
    component_instances: (day.component_instances || []).map((inst) => {
      const gid = inst.group_id ?? null;
      let nextGroupId = null;
      if (gid != null) {
        if (!groupMap.has(gid)) groupMap.set(gid, newInstanceId());
        nextGroupId = groupMap.get(gid);
      }
      return normalizeComponent(
        {
          ...inst,
          instance_id: newInstanceId(),
          group_id: nextGroupId,
          group_label: inst.group_label ?? null,
        },
        0,
      );
    }),
  }));
}

function weekStartIndex(weekNumber) {
  return (weekNumber - 1) * DAY_COUNT;
}

function assertWeekNumber(draft, weekNumber) {
  const weeks = weekCount(draft);
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > weeks) {
    throw new Error(`Week ${weekNumber} not found`);
  }
}

/** Insert a copy of `weekNumber` immediately after it, with fresh ids. */
export function duplicateWeek(draft, weekNumber) {
  const next = cloneDraft(draft);
  assertCanAddWeek(next);
  assertWeekNumber(next, weekNumber);
  const start = weekStartIndex(weekNumber);
  const copied = copyWeekDays(next.days.slice(start, start + DAY_COUNT));
  next.days.splice(start + DAY_COUNT, 0, ...copied);
  return normalizePositions(renumberDays(next));
}

/** Remove the 7 days of `weekNumber` and renumber the remainder. */
export function removeWeek(draft, weekNumber) {
  const next = cloneDraft(draft);
  if (weekCount(next) === 1) {
    throw new Error("a program needs at least one week");
  }
  assertWeekNumber(next, weekNumber);
  next.days.splice(weekStartIndex(weekNumber), DAY_COUNT);
  return normalizePositions(renumberDays(next));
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
    group_id: null,
    group_label: null,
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
    group_id: null,
    group_label: null,
    items: normalizeItems(block?.items || []),
  };
}

/**
 * C1 constructor — workout drop expands into N component instances
 * (one per constituent block) so the coach can tweak them individually.
 */
export function componentFromWorkout(workout) {
  const blocks = workout?.blocks || [];
  const groupId = newInstanceId();
  const groupLabel = workout?.title || workout?.name || "Workout";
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
    group_id: groupId,
    group_label: groupLabel,
    items: normalizeItems(block?.items || []),
  }));
}

/**
 * Group membership at a 0-based insertion index. Returns `{ group_id, group_label }`
 * only when `at` is strictly inside a run (both neighbors share a non-null
 * group_id). Boundaries — before the first member or after the last — are
 * outside by design.
 */
export function groupContextAt(instances, at) {
  const list = instances || [];
  if (
    at > 0 &&
    at < list.length &&
    list[at - 1].group_id != null &&
    list[at - 1].group_id === list[at].group_id
  ) {
    return {
      group_id: list[at - 1].group_id,
      group_label: list[at - 1].group_label ?? null,
    };
  }
  return null;
}

/**
 * Membership for a placement. `groupOverride` (when provided, including
 * `{ group_id: null, group_label: null }`) wins over `groupContextAt`.
 */
function groupFieldsForInsert(instances, at, groupOverride) {
  if (groupOverride !== undefined) {
    return {
      group_id: groupOverride.group_id ?? null,
      group_label: groupOverride.group_label ?? null,
    };
  }
  const ctx = groupContextAt(instances, at);
  return {
    group_id: ctx ? ctx.group_id : null,
    group_label: ctx ? ctx.group_label : null,
  };
}

function sharedGroupId(instances) {
  if (!instances.length) return null;
  const id = instances[0].group_id ?? null;
  for (const inst of instances) {
    if ((inst.group_id ?? null) !== id) return null;
  }
  return id;
}

/** If `at` bisects a foreign group run, snap to the first index after that run. */
function snapInsertAtAfterForeignGroup(instances, at, movingGroupId) {
  const ctx = groupContextAt(instances, at);
  if (ctx == null || ctx.group_id === movingGroupId) return at;
  const gid = ctx.group_id;
  let end = at;
  while (end < instances.length && instances[end].group_id === gid) {
    end += 1;
  }
  return end;
}

/**
 * Place one ready component instance onto a day.
 * @param {number} [insertAt] zero-based index; defaults to end
 * @param {{ group_id: string|null, group_label: string|null }} [groupOverride]
 *   when provided, stamps these fields instead of `groupContextAt`
 */
export function addComponentToDay(draft, dayNumber, component, insertAt, groupOverride) {
  const next = cloneDraft(draft);
  const idx = dayIndex(next, dayNumber);
  const list = next.days[idx].component_instances || [];
  const at = insertAt == null ? list.length : Math.max(0, Math.min(insertAt, list.length));
  const group = groupFieldsForInsert(list, at, groupOverride);
  const placement = normalizeComponent(
    {
      ...component,
      instance_id: component.instance_id || newInstanceId(),
      group_id: group.group_id,
      group_label: group.group_label,
    },
    0,
  );
  list.splice(at, 0, placement);
  next.days[idx].component_instances = list;
  return normalizePositions(next);
}

/** Place multiple components (e.g. workout expansion) starting at insertAt. */
export function addComponentsToDay(draft, dayNumber, components, insertAt) {
  const incoming = components || [];
  if (!incoming.length) return draft;
  const next = cloneDraft(draft);
  const idx = dayIndex(next, dayNumber);
  const list = next.days[idx].component_instances || [];
  const at = insertAt == null ? list.length : Math.max(0, Math.min(insertAt, list.length));
  const ctx = groupContextAt(list, at);
  const placements = incoming.map((component) =>
    normalizeComponent(
      {
        ...component,
        instance_id: component.instance_id || newInstanceId(),
        group_id: ctx ? ctx.group_id : (component.group_id ?? null),
        group_label: ctx ? ctx.group_label : (component.group_label ?? null),
      },
      0,
    ),
  );
  list.splice(at, 0, ...placements);
  next.days[idx].component_instances = list;
  return normalizePositions(next);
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

/** Remove several placements at once (e.g. a whole workout group). */
export function removeComponents(draft, instanceIds) {
  const ids = new Set(instanceIds || []);
  if (!ids.size) return cloneDraft(draft);
  const next = cloneDraft(draft);
  for (const day of next.days) {
    day.component_instances = (day.component_instances || []).filter(
      (inst) => !ids.has(inst.instance_id),
    );
  }
  return normalizePositions(next);
}

/**
 * Move several placements (in draft order) to one day, keeping their
 * relative order. insertAt is expressed against the target day's list
 * before removal; it is adjusted for moved items that sat above it.
 */
export function moveComponents(draft, instanceIds, toDayNumber, insertAt) {
  const ids = new Set(instanceIds || []);
  if (!ids.size) return cloneDraft(draft);
  const next = cloneDraft(draft);
  const targetIdx = dayIndex(next, toDayNumber);
  const targetBefore = next.days[targetIdx].component_instances || [];
  const at =
    insertAt == null
      ? targetBefore.length
      : Math.max(0, Math.min(insertAt, targetBefore.length));
  let removedBefore = 0;
  targetBefore.forEach((inst, i) => {
    if (ids.has(inst.instance_id) && i < at) removedBefore += 1;
  });

  const moving = [];
  for (const day of next.days) {
    const remaining = [];
    for (const inst of day.component_instances || []) {
      if (ids.has(inst.instance_id)) moving.push(inst);
      else remaining.push(inst);
    }
    day.component_instances = remaining;
  }
  if (!moving.length) return normalizePositions(next);

  const list = next.days[targetIdx].component_instances || [];
  const finalAt = Math.max(0, Math.min(at - removedBefore, list.length));
  const snappedAt = snapInsertAtAfterForeignGroup(
    list,
    finalAt,
    sharedGroupId(moving),
  );
  list.splice(snappedAt, 0, ...moving);
  next.days[targetIdx].component_instances = list;
  return normalizePositions(next);
}

/**
 * Group a day's instances for rendering: contiguous runs that share the
 * same non-null group_id (length >= 2) collapse into one workout group
 * node. Membership is persisted on each instance; grouping never uses
 * origin. Singleton runs and null group_id render as singles.
 *
 * Returns [{ type: "single", instance, index } | { type: "group",
 * key, group_id, label, instances, firstIndex }].
 */
export function groupDayInstances(instances) {
  const nodes = [];
  const list = instances || [];
  let i = 0;
  while (i < list.length) {
    const inst = list[i];
    const groupId = inst.group_id ?? null;
    if (groupId == null) {
      nodes.push({ type: "single", instance: inst, index: i });
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < list.length && list[j].group_id === groupId) {
      j += 1;
    }
    if (j - i >= 2) {
      nodes.push({
        type: "group",
        key: list[i].instance_id,
        group_id: groupId,
        label: list[i].group_label,
        instances: list.slice(i, j),
        firstIndex: i,
      });
    } else {
      nodes.push({ type: "single", instance: inst, index: i });
    }
    i = j;
  }
  return nodes;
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

export function moveComponent(draft, instanceId, toDayNumber, insertAt, groupOverride) {
  const next = cloneDraft(draft);
  let moving = null;
  let sourceDayNumber = null;
  let sourceIndex = -1;
  for (const day of next.days) {
    const i = (day.component_instances || []).findIndex((inst) => inst.instance_id === instanceId);
    if (i >= 0) {
      moving = day.component_instances[i];
      day.component_instances.splice(i, 1);
      sourceDayNumber = day.day_number;
      sourceIndex = i;
      break;
    }
  }
  if (!moving) throw new Error(`instance ${instanceId} not found`);
  const idx = dayIndex(next, toDayNumber);
  const list = next.days[idx].component_instances || [];
  // insertAt arrives in pre-removal index space; same-day gaps after the
  // moving pill shift down by one once it is pulled out.
  const adjusted =
    insertAt != null && sourceDayNumber === toDayNumber && insertAt > sourceIndex
      ? insertAt - 1
      : insertAt;
  const at = adjusted == null ? list.length : Math.max(0, Math.min(adjusted, list.length));
  const group = groupFieldsForInsert(list, at, groupOverride);
  moving.group_id = group.group_id;
  moving.group_label = group.group_label;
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

function findInstanceLocation(draft, instanceId) {
  for (const day of draft.days || []) {
    const list = day.component_instances || [];
    const index = list.findIndex((inst) => inst.instance_id === instanceId);
    if (index >= 0) return { day, index, inst: list[index] };
  }
  return null;
}

function findInstance(draft, instanceId) {
  return findInstanceLocation(draft, instanceId)?.inst ?? null;
}

function clampInsertAt(list, insertAt) {
  const length = (list || []).length;
  return insertAt == null ? length : Math.max(0, Math.min(insertAt, length));
}

function promoteIfNeeded(inst) {
  if (inst.component_type === "single" && (inst.items || []).length >= 2) {
    inst.component_type = "linked_set";
  }
}

/**
 * After an item is removed: delete the component if empty; auto-demote
 * linked_set → single when one item remains. circuit/warmup/cooldown keep type.
 */
function applySourceCleanup(day, inst) {
  const items = inst.items || [];
  if (items.length === 0) {
    day.component_instances = (day.component_instances || []).filter(
      (row) => row.instance_id !== inst.instance_id,
    );
    return;
  }
  if (items.length === 1 && inst.component_type === "linked_set") {
    inst.component_type = "single";
  }
  inst.items = normalizeItems(items);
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

const DOSE_PATCH_KEYS = ["sets", "reps", "durationSeconds", "restSeconds"];

function hasDosePatch(patch) {
  return DOSE_PATCH_KEYS.some((key) => Object.prototype.hasOwnProperty.call(patch || {}, key));
}

/**
 * Merge a patch into item.prescription. Does not mutate movement_id.
 * Patch keys: sets, reps, durationSeconds, restSeconds, note.
 *
 * Clones the existing prescription first so unknown keys (`raw`, nested
 * structures, `note`, etc.) survive dose edits. `note` is independent of
 * dose parsing and is allowed on non-editable (complex/raw) prescriptions.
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
  if (hasDosePatch(patch) && !isEditablePrescription(item.prescription)) {
    throw new Error("prescription is not safely editable");
  }
  // Clone the whole object — do not rebuild from known keys, or `raw` / `note`
  // / other opaque fields would be dropped on a sets/reps/rest edit.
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

  if (patch && Object.prototype.hasOwnProperty.call(patch, "note")) {
    const trimmed = String(patch.note ?? "").trim();
    if (!trimmed) {
      delete prescription.note;
    } else {
      prescription.note = trimmed.slice(0, NOTE_MAX);
    }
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

/**
 * Human-readable one-line summary of a prescription ("3×10 · 60s rest",
 * "2×45s"). Falls back to the raw source text for prescriptions the editor
 * cannot represent, and null when there is nothing meaningful to show.
 */
export function formatPrescriptionSummary(prescription) {
  if (!prescription || typeof prescription !== "object") return null;
  if (!isEditablePrescription(prescription)) {
    return prescription.raw || "Complex prescription";
  }
  const sets = prescription.sets;
  const target = prescription.target;
  const rest = prescription.rest?.seconds;
  let core = null;
  if (target?.kind === "reps" && target.value != null) {
    core = `${sets ?? "?"}×${target.value}`;
  } else if (target?.kind === "duration" && target.value != null) {
    core = `${sets ?? "?"}×${target.value}s`;
  } else if (sets != null) {
    core = `${sets} sets`;
  }
  if (!core) return prescription.raw || null;
  return rest != null ? `${core} · ${rest}s rest` : core;
}

function normalizeSummaryText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[*×x]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Item-row dose summary. Returns null when the formatted prescription is
 * only a restatement of the movement name, so the calendar does not repeat
 * "Sit-Up" under "Sit-Up". Legitimate doses (3×10, duration, distance,
 * coaching instructions) are left intact.
 */
export function itemPrescriptionSummary(item) {
  const summary = formatPrescriptionSummary(item?.prescription);
  if (!summary) return null;
  const name = item?.movement_name;
  if (!name) return summary;
  if (normalizeSummaryText(summary) === normalizeSummaryText(name)) return null;
  return summary;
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

/**
 * Pull one exercise out of a component and place it as a new single on a day.
 * insertAt is expressed against the target day's list before any same-day
 * source cleanup. Workout-group adoption uses the same strictly-inside rule
 * as addComponentToDay unless `groupOverride` is provided.
 */
export function extractItemToDay(
  draft,
  instanceId,
  itemIndex,
  toDayNumber,
  insertAt,
  groupOverride,
) {
  const next = cloneDraft(draft);
  const sourceLoc = findInstanceLocation(next, instanceId);
  if (!sourceLoc) throw new Error(`instance ${instanceId} not found`);
  const remaining = [...(sourceLoc.inst.items || [])];
  if (itemIndex < 0 || itemIndex >= remaining.length) {
    throw new Error(`item index ${itemIndex} out of range`);
  }
  const [extracted] = remaining.splice(itemIndex, 1);

  const targetIdx = dayIndex(next, toDayNumber);
  const targetList = next.days[targetIdx].component_instances || [];
  const at = clampInsertAt(targetList, insertAt);
  const group = groupFieldsForInsert(targetList, at, groupOverride);
  const placement = normalizeComponent(
    {
      instance_id: newInstanceId(),
      component_type: "single",
      name: extracted.movement_name,
      description: null,
      origin: emptyOrigin("exercise"),
      group_id: group.group_id,
      group_label: group.group_label,
      items: [extracted],
    },
    0,
  );
  targetList.splice(at, 0, placement);
  next.days[targetIdx].component_instances = targetList;

  sourceLoc.inst.items = remaining;
  applySourceCleanup(sourceLoc.day, sourceLoc.inst);
  return normalizePositions(next);
}

/**
 * Move an exercise between two components (or reorder within one).
 * insertItemAt is clamped against the target items after the source removal
 * when moving within the same component; null appends.
 */
export function moveItemToComponent(draft, fromInstanceId, itemIndex, toInstanceId, insertItemAt) {
  const next = cloneDraft(draft);
  const fromLoc = findInstanceLocation(next, fromInstanceId);
  if (!fromLoc) throw new Error(`instance ${fromInstanceId} not found`);
  const fromItems = [...(fromLoc.inst.items || [])];
  if (itemIndex < 0 || itemIndex >= fromItems.length) {
    throw new Error(`item index ${itemIndex} out of range`);
  }

  if (fromInstanceId === toInstanceId) {
    const [moved] = fromItems.splice(itemIndex, 1);
    // insertItemAt arrives in pre-removal index space; gaps after the moved
    // item shift down by one once it is pulled out.
    const adjusted =
      insertItemAt != null && insertItemAt > itemIndex ? insertItemAt - 1 : insertItemAt;
    const at = clampInsertAt(fromItems, adjusted);
    fromItems.splice(at, 0, moved);
    fromLoc.inst.items = normalizeItems(fromItems);
    return normalizePositions(next);
  }

  const toLoc = findInstanceLocation(next, toInstanceId);
  if (!toLoc) throw new Error(`instance ${toInstanceId} not found`);
  const [moved] = fromItems.splice(itemIndex, 1);
  fromLoc.inst.items = fromItems;
  applySourceCleanup(fromLoc.day, fromLoc.inst);

  const toItems = [...(toLoc.inst.items || [])];
  const at = clampInsertAt(toItems, insertItemAt);
  toItems.splice(at, 0, moved);
  toLoc.inst.items = normalizeItems(toItems);
  promoteIfNeeded(toLoc.inst);
  return normalizePositions(next);
}

/** Insert a library exercise into a placed component (default C2 prescription). */
export function addExerciseToComponent(draft, instanceId, exercise, insertItemAt) {
  const next = cloneDraft(draft);
  const loc = findInstanceLocation(next, instanceId);
  if (!loc) throw new Error(`instance ${instanceId} not found`);
  const items = [...(loc.inst.items || [])];
  const at = clampInsertAt(items, insertItemAt);
  items.splice(at, 0, {
    movement_id: exercise?.movement_id,
    movement_name: exercise?.name ?? null,
    order_index: 0,
    prescription: clonePrescription(DEFAULT_EXERCISE_PRESCRIPTION),
  });
  loc.inst.items = normalizeItems(items);
  promoteIfNeeded(loc.inst);
  return normalizePositions(next);
}

/**
 * Fold a one-exercise component into another. Source and target may live on
 * different days. Throws if the source has more than one item or is the target.
 */
export function absorbComponentIntoComponent(
  draft,
  sourceInstanceId,
  targetInstanceId,
  insertItemAt,
) {
  if (sourceInstanceId === targetInstanceId) {
    throw new Error("cannot absorb a component into itself");
  }
  const next = cloneDraft(draft);
  const sourceLoc = findInstanceLocation(next, sourceInstanceId);
  if (!sourceLoc) throw new Error(`instance ${sourceInstanceId} not found`);
  const sourceItems = [...(sourceLoc.inst.items || [])];
  if (sourceItems.length !== 1) {
    throw new Error("only single-exercise components can be absorbed");
  }
  const toLoc = findInstanceLocation(next, targetInstanceId);
  if (!toLoc) throw new Error(`instance ${targetInstanceId} not found`);

  const toItems = [...(toLoc.inst.items || [])];
  const at = clampInsertAt(toItems, insertItemAt);
  toItems.splice(at, 0, sourceItems[0]);
  toLoc.inst.items = normalizeItems(toItems);
  promoteIfNeeded(toLoc.inst);

  sourceLoc.inst.items = [];
  applySourceCleanup(sourceLoc.day, sourceLoc.inst);
  return normalizePositions(next);
}

export { FORMAT_VERSION, DAY_COUNT };
