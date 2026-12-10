/**
 * Cursor that makes a keyset list (id desc, `id < cursor`) start exactly at
 * `id`. The API has no endpoint to read a single run or review; with
 * `limit=1` and this cursor, the first item of their list is the one wanted.
 * Null when `id` is not a UUID.
 */
export function cursorAt(id: string): string | null {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const tail = id.slice(24);
  if (/^f+$/i.test(tail)) return null;
  return id.slice(0, 24).toLowerCase() + (BigInt(`0x${tail}`) + 1n).toString(16).padStart(12, "0");
}

/** First 8 characters, for compact display. Show the full id in `title`. */
export const shortId = (id: string): string => id.slice(0, 8);
