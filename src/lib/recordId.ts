/** Persistence IDs are UUIDs; positive integers remain readable during cutover. */
export type RecordId = string | number;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Keep route validation aligned with the backend's models/identifiers.js.
export function recordId(value: unknown): RecordId | null {
  if (typeof value === "string" && UUID_PATTERN.test(value)) return value.toLowerCase();
  if ((typeof value === "number" || typeof value === "string") && /^[1-9]\d*$/.test(String(value))) {
    const legacy = Number(value);
    if (Number.isSafeInteger(legacy)) return legacy;
  }
  return null;
}

/**
 * A record's ID as people see it: the first 6 characters of a UUID ("0896F0"). Keep in step with
 * the backend's shortId; the admin search finds records by it. Links and API calls need the full ID.
 */
export function shortId(value: unknown): string {
  const text = String(value ?? "");
  return UUID_PATTERN.test(text) ? text.slice(0, 6).toUpperCase() : text;
}

/** Saved text, such as an old admin notification, with every whole UUID in it shortened. */
export const shortenIds = (text: string | null | undefined) =>
  (text ?? "").replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, shortId);
