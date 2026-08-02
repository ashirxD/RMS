import { v7 as uuidV7, validate as isUuid } from 'uuid';

/**
 * Generate a time-ordered UUID (RFC 9562 version 7).
 *
 * v7 rather than v4 is a deliberate offline-first choice:
 *
 *  1. Several tills generate primary keys concurrently with no coordination and
 *     no connectivity, so keys must be globally unique without a sequence.
 *  2. v7 embeds a millisecond timestamp in its high bits, so keys sort
 *     chronologically. That keeps SQLite's B-tree appending to the right-hand
 *     edge instead of fragmenting on random inserts, and it gives cloud sync a
 *     natural ordering for replaying an outbox.
 */
export function createId(): string {
  return uuidV7();
}

/** Validate that a string is a well-formed UUID of any version. */
export function isValidId(value: string): boolean {
  return isUuid(value);
}
