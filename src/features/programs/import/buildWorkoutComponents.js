function numericPosition(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function sourceId(item, index) {
  return item?.id == null ? `missing-item-id-${index + 1}` : String(item.id);
}

function issue(code, severity, sourceIdValue, message) {
  return {
    code,
    severity,
    source_type: "workout_item",
    source_id: sourceIdValue,
    message,
  };
}

/**
 * Converts one TrueCoach workout's flat items into structural components.
 * It deliberately keeps the original source items intact for the integration
 * layer, which is responsible for creating exercise prescriptions.
 */
export function buildWorkoutComponents(workoutItems) {
  const issues = [];
  const items = Array.isArray(workoutItems) ? workoutItems : [];

  if (!Array.isArray(workoutItems)) {
    issues.push(issue(
      "INVALID_WORKOUT_ITEMS",
      "error",
      null,
      "WorkoutItems must be an array.",
    ));
  }

  const normalized = items.map((item, index) => {
    const id = sourceId(item, index);
    const position = numericPosition(item?.position);

    if (position == null) {
      issues.push(issue(
        "MISSING_ITEM_POSITION",
        "error",
        id,
        "WorkoutItem is missing a numeric position.",
      ));
    }

    return { item, id, position, index };
  });

  const positions = new Map();
  normalized.forEach((entry) => {
    if (entry.position == null) return;
    const samePosition = positions.get(entry.position) || [];
    samePosition.push(entry);
    positions.set(entry.position, samePosition);
  });
  positions.forEach((entries, position) => {
    if (entries.length < 2) return;
    entries.forEach((entry) => {
      issues.push(issue(
        "DUPLICATE_ITEM_POSITION",
        "warning",
        entry.id,
        `Two WorkoutItems share position ${position}.`,
      ));
    });
  });

  const sorted = [...normalized].sort((left, right) => {
    if (left.position != null && right.position != null && left.position !== right.position) {
      return left.position - right.position;
    }
    if (left.position != null && right.position == null) return -1;
    if (left.position == null && right.position != null) return 1;
    return left.id.localeCompare(right.id);
  });

  const components = [];
  let cursor = 0;

  while (cursor < sorted.length) {
    const entry = sorted[cursor];
    const { item } = entry;

    if (item?.is_circuit === true) {
      components.push({
        type: "circuit",
        position: entry.position,
        source_item_ids: [entry.id],
        source_items: [item],
      });
      cursor += 1;
      continue;
    }

    if (item?.linked !== true) {
      components.push({
        type: "single",
        position: entry.position,
        source_item_ids: [entry.id],
        source_items: [item],
      });
      cursor += 1;
      continue;
    }

    const chain = [entry];
    cursor += 1;
    let closed = false;

    while (cursor < sorted.length) {
      const candidate = sorted[cursor];

      if (candidate.item?.is_circuit === true) {
        issues.push(issue(
          "LINKED_CHAIN_INTERRUPTED_BY_CIRCUIT",
          "error",
          entry.id,
          "A linked WorkoutItem chain was interrupted by a circuit item.",
        ));
        break;
      }

      chain.push(candidate);
      cursor += 1;

      if (candidate.item?.linked !== true) {
        closed = true;
        break;
      }
    }

    if (!closed) {
      issues.push(issue(
        "DANGLING_LINKED_ITEM",
        "error",
        entry.id,
        "A linked WorkoutItem chain did not end with linked: false.",
      ));
    }

    components.push({
      type: "linked_set",
      position: entry.position,
      source_item_ids: chain.map((chainEntry) => chainEntry.id),
      source_items: chain.map((chainEntry) => chainEntry.item),
    });
  }

  return { components, issues };
}
