/**
 * Loan dates are UTC calendar days stored as "YYYY-MM-DD" strings.
 * Lexicographic comparison of ISO dates equals chronological comparison.
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function todayUtc(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Inclusive number of days in [start, end]. */
export function daysInclusive(start: string, end: string): number {
  const ms =
    new Date(`${end}T00:00:00Z`).getTime() -
    new Date(`${start}T00:00:00Z`).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

export function daysBetween(from: string, to: string): number {
  return daysInclusive(from, to) - 1;
}

/** Two inclusive ranges overlap if each starts on/before the other ends. */
export function rangesOverlap(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

export type DerivedLoanState =
  | "requested"
  | "upcoming"
  | "current"
  | "overdue"
  | "declined"
  | "cancelled"
  | "returned";

/** "current" and "overdue" are never stored: they are derived from dates (UTC). */
export function deriveLoanState(
  loan: { status: string; startDate: string; endDate: string },
  today: string,
): DerivedLoanState {
  if (loan.status !== "approved") return loan.status as DerivedLoanState;
  if (today < loan.startDate) return "upcoming";
  if (today > loan.endDate) return "overdue";
  return "current";
}

/**
 * Convex caches query results until the data they read changes, and time is not
 * "data". So queries that depend on today take it as an argument (a new day = new
 * args = a fresh run). The client sends its UTC date; we accept it only within
 * ±1 day of the server clock, so it can't be used to look into the past or future.
 */
export function resolveToday(clientToday: string | undefined, now: number = Date.now()): string {
  const server = todayUtc(now);
  if (
    clientToday &&
    isIsoDate(clientToday) &&
    clientToday >= addDays(server, -1) &&
    clientToday <= addDays(server, 1)
  ) {
    return clientToday;
  }
  return server;
}
