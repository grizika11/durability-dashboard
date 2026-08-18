/**
 * Canonical fingerprint for calendar draft payloads.
 *
 * Postgres jsonb reorders object keys (by length). Fingerprinting both the
 * local draft and the server round-trip through this stable-key stringifier
 * keeps `isSaved` honest across save/refresh.
 */

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    .join(",")}}`;
}

/** Return a stable fingerprint string for any draft-shaped payload. */
export function draftFingerprint(payload) {
  return stableStringify(payload ?? null);
}
