function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function warningSuffix(warningCount) {
  if (!warningCount) return "";
  return ` ${plural(warningCount, "warning")}.`;
}

export function formatImportProgress(progress) {
  if (!progress || progress.total == null) return "Importing…";
  return `Importing ${progress.index + 1} of ${progress.total}…`;
}

export function formatImportSuccess({ prepared, outcome }) {
  const warnings = warningSuffix(prepared?.warningCount || 0);

  if (prepared?.kind === "single") {
    if (outcome?.noOp) {
      return `Program already imported — opened existing copy.${warnings ? ` ·${warnings}` : ""}`;
    }
    return `Program imported successfully.${warnings ? ` ·${warnings}` : ""}`;
  }

  const bits = [];
  if (outcome?.created) bits.push(`${outcome.created} created`);
  if (outcome?.noOp) bits.push(`${outcome.noOp} already imported`);
  const detail = bits.length ? `: ${bits.join(", ")}` : "";
  return `Imported ${plural(outcome?.completed || 0, "program")}${detail}.${warnings}`;
}

export function formatImportFailure({ outcome }) {
  const failed = outcome?.failure;
  const name = failed?.entry?.name || "a program";
  const reason = failed?.error?.message || "Import failed";
  const completed = outcome?.completed || 0;
  const total = outcome?.total;
  if (completed > 0 && total != null) {
    return `Imported ${completed} of ${total} programs, then failed on ${name}: ${reason}`;
  }
  return `Import failed on ${name}: ${reason}`;
}
