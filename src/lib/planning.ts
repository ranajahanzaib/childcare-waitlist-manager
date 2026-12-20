export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function overlap(a: number, b: number, c: number, d: number) {
  return Math.max(0, Math.min(b, d) - Math.max(a, c));
}
type Schedule = { days: string[]; start: string; end: string };
export function compare(required: Schedule, offered: Schedule) {
  const daily = Math.max(0, minutes(required.end) - minutes(required.start));
  const requiredMinutes = daily * required.days.length;
  const covered = required.days.reduce(
    (sum, day) =>
      sum +
      (offered.days.includes(day)
        ? overlap(
            minutes(required.start),
            minutes(required.end),
            minutes(offered.start),
            minutes(offered.end),
          )
        : 0),
    0,
  );
  return {
    requiredMinutes,
    covered,
    uncovered: requiredMinutes - covered,
    percent: requiredMinutes
      ? Math.round((covered / requiredMinutes) * 100)
      : 0,
  };
}
export function isExpired(deadline: Date, now: number) {
  return +deadline <= now;
}
export function creditUnits(minutes: number, increment = 15) {
  if (
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    !Number.isInteger(increment) ||
    increment <= 0 ||
    increment % 15 !== 0
  )
    throw Error("Invalid duration");
  return (Math.ceil(minutes / increment) * increment) / 15;
}

export type Interval = { start: number; end: number };
export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = intervals
    .filter((i) => i.end > i.start)
    .map((i) => ({ ...i }))
    .sort((a, b) => a.start - b.start);
  const result: Interval[] = [];
  for (const i of sorted) {
    const last = result[result.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else result.push(i);
  }
  return result;
}
export function gaps(required: Interval, covered: Interval[]): Interval[] {
  const clipped = mergeIntervals(
    covered.map((i) => ({
      start: Math.max(required.start, i.start),
      end: Math.min(required.end, i.end),
    })),
  );
  const result: Interval[] = [];
  let cursor = required.start;
  for (const i of clipped) {
    if (i.start > cursor) result.push({ start: cursor, end: i.start });
    cursor = Math.max(cursor, i.end);
  }
  if (cursor < required.end) result.push({ start: cursor, end: required.end });
  return result;
}
export function validInvitation(expires: Date, used: boolean, now: number) {
  return !used && +expires > now;
}
export function canTransition(from: string, to: string) {
  const transitions: Record<string, string[]> = {
    Open: ["Offer received", "Cancelled", "Expired"],
    "Offer received": ["Confirmed", "Cancelled", "Expired"],
    Confirmed: ["In progress", "Completion requested", "Cancelled", "Disputed"],
    "In progress": ["Completion requested", "Disputed"],
    "Completion requested": ["Completed", "Disputed"],
    Disputed: ["Completed", "Cancelled"],
  };
  return transitions[from]?.includes(to) ?? false;
}

export function compatibility(
  required: Schedule & { budget: number; startDate: string },
  offer: Schedule & { monthly: number; startDate: string },
  weights: { coverage: number; cost: number; start: number },
) {
  const coverage = compare(required, offer).percent;
  const cost =
    offer.monthly <= required.budget
      ? 100
      : required.budget > 0
        ? Math.round((required.budget / offer.monthly) * 100)
        : 0;
  const gap = Math.max(
    0,
    Math.round(
      (Date.parse(offer.startDate) - Date.parse(required.startDate)) / 86400000,
    ),
  );
  const start = Math.max(0, 100 - gap * 5);
  const total = weights.coverage + weights.cost + weights.start;
  return {
    coverage,
    cost,
    start,
    gap,
    score: total
      ? Math.round(
          (coverage * weights.coverage +
            cost * weights.cost +
            start * weights.start) /
            total,
        )
      : 0,
  };
}
