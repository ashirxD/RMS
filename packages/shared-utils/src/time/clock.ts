import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);

/**
 * Canonical timestamp format for anything persisted or synchronised.
 *
 * Every stored instant is UTC ISO-8601. Restaurants run across time zones and
 * tills keep running through daylight-saving transitions; storing local time
 * makes ordering and reconciliation ambiguous exactly when it matters most.
 * Local time is a *presentation* concern and is applied only at render time.
 */
export function nowIso(): string {
  return dayjs.utc().toISOString();
}

/** Normalise any accepted date input to a UTC ISO-8601 string. */
export function toIso(value: Date | string | number): string {
  return dayjs(value).utc().toISOString();
}

/**
 * Format an instant for display in the operator's local time zone.
 *
 * @param value  UTC ISO-8601 string, `Date`, or epoch milliseconds.
 * @param format dayjs format token string.
 */
export function formatLocal(value: Date | string | number, format = 'DD MMM YYYY, HH:mm'): string {
  return dayjs(value).local().format(format);
}

/**
 * An injectable clock.
 *
 * Services take this as a dependency rather than calling `nowIso()` directly,
 * which keeps time-dependent business rules (shift boundaries, receipt
 * timestamps, sync windows) deterministic under test.
 */
export interface Clock {
  nowIso(): string;
}

export const systemClock: Clock = Object.freeze({ nowIso });
