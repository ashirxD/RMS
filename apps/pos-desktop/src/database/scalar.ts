/**
 * Readers for single-column aggregate results.
 *
 * `count(*)` and `coalesce(max(x), -1) + 1` come back as `unknown` from
 * better-sqlite3, and the `no-unsafe-*` lint family forbids asserting them.
 * These narrow once, in one place, instead of at every call site.
 */

export function readScalarNumber(row: unknown, column = 'n', fallback = 0): number {
  if (typeof row === 'object' && row !== null && column in row) {
    const value = (row as Record<string, unknown>)[column];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  return fallback;
}

export function readScalarString(row: unknown, column: string): string | null {
  if (typeof row === 'object' && row !== null && column in row) {
    const value: unknown = Reflect.get(row, column);
    if (typeof value === 'string') {
      return value;
    }
  }
  return null;
}

/**
 * Pull one text column out of a result set, dropping anything unreadable.
 *
 * `sqlite_master` and `pragma_table_info` are both queried this way in several
 * places; doing the narrowing once keeps the call sites free of casts.
 */
export function readColumnTexts(rows: readonly unknown[], column: string): readonly string[] {
  return rows
    .map((row) => readScalarString(row, column))
    .filter((value): value is string => value !== null);
}
