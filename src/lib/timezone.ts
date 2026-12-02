export const APP_TIMEZONE = process.env.APP_TIMEZONE?.trim() || "Asia/Kuala_Lumpur";

interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0=Sun ... 6=Sat
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getZonedParts(
  ms: number,
  timeZone = APP_TIMEZONE
): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date(ms));
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    lookup[part.type] = part.value;
  }

  return {
    year: Number(lookup.year),
    month: Number(lookup.month),
    day: Number(lookup.day),
    hour: Number(lookup.hour) % 24,
    minute: Number(lookup.minute),
    second: Number(lookup.second),
    weekday: WEEKDAY_MAP[lookup.weekday] ?? 0,
  };
}

/**
 * Converts a local calendar date/time in the configured timezone into UTC epoch ms.
 */
function zonedDateTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  timeZone = APP_TIMEZONE
): number {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  const zoned = getZonedParts(utcGuess, timeZone);
  const zonedAsUtc = Date.UTC(
    zoned.year,
    zoned.month - 1,
    zoned.day,
    zoned.hour,
    zoned.minute,
    zoned.second
  );
  const offsetMs = zonedAsUtc - utcGuess;
  return utcGuess - offsetMs;
}

export function getDayRange(nowMs = Date.now(), timeZone = APP_TIMEZONE): {
  start: number;
  end: number;
} {
  const p = getZonedParts(nowMs, timeZone);
  const start = zonedDateTimeToUtcMs(p.year, p.month, p.day, 0, 0, 0, timeZone);
  const nextDay = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const end =
    zonedDateTimeToUtcMs(
      nextDay.getUTCFullYear(),
      nextDay.getUTCMonth() + 1,
      nextDay.getUTCDate(),
      0,
      0,
      0,
      timeZone
    ) - 1;
  return { start, end };
}

/**
 * Monday 00:00:00 to Sunday 23:59:59.999 in the configured timezone.
 */
export function getWeekRange(nowMs = Date.now(), timeZone = APP_TIMEZONE): {
  start: number;
  end: number;
} {
  const p = getZonedParts(nowMs, timeZone);
  const daysSinceMonday = (p.weekday + 6) % 7;
  const monday = new Date(Date.UTC(p.year, p.month - 1, p.day - daysSinceMonday));
  const nextMonday = new Date(
    Date.UTC(
      monday.getUTCFullYear(),
      monday.getUTCMonth(),
      monday.getUTCDate() + 7
    )
  );

  const start = zonedDateTimeToUtcMs(
    monday.getUTCFullYear(),
    monday.getUTCMonth() + 1,
    monday.getUTCDate(),
    0,
    0,
    0,
    timeZone
  );
  const end =
    zonedDateTimeToUtcMs(
      nextMonday.getUTCFullYear(),
      nextMonday.getUTCMonth() + 1,
      nextMonday.getUTCDate(),
      0,
      0,
      0,
      timeZone
    ) - 1;

  return { start, end };
}

export function getMonthRange(nowMs = Date.now(), timeZone = APP_TIMEZONE): {
  start: number;
  end: number;
} {
  const p = getZonedParts(nowMs, timeZone);
  const start = zonedDateTimeToUtcMs(p.year, p.month, 1, 0, 0, 0, timeZone);
  const nextMonth = new Date(Date.UTC(p.year, p.month, 1));
  const end =
    zonedDateTimeToUtcMs(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth() + 1,
      1,
      0,
      0,
      0,
      timeZone
    ) - 1;

  return { start, end };
}

export function formatDateKey(ms: number, timeZone = APP_TIMEZONE): string {
  const p = getZonedParts(ms, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function formatDayHeading(
  dateKey: string,
  nowMs = Date.now(),
  timeZone = APP_TIMEZONE
): string {
  const todayKey = formatDateKey(nowMs, timeZone);
  if (dateKey === todayKey) return "Today";

  const yesterdayKey = formatDateKey(nowMs - 86_400_000, timeZone);
  if (dateKey === yesterdayKey) return "Yesterday";

  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-MY", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: y !== getZonedParts(nowMs, timeZone).year ? "numeric" : undefined,
  }).format(date);
}

export function formatTimeShort(ms: number, timeZone = APP_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(ms));
}

export function formatDateTimeInput(ms: number, timeZone = APP_TIMEZONE): string {
  const p = getZonedParts(ms, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function parseLocalDateTimeInput(
  value: string,
  timeZone = APP_TIMEZONE
): number | null {
  const match = value
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;

  const [, y, mo, d, h, mi, s] = match;
  return zonedDateTimeToUtcMs(
    Number(y),
    Number(mo),
    Number(d),
    Number(h),
    Number(mi),
    Number(s ?? 0),
    timeZone
  );
}
