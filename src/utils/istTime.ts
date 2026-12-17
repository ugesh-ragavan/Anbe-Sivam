export const IST_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface IstDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  isoDate: string; // YYYY-MM-DD in IST
  hhmm: string; // HH:MM in IST (24h)
}

function parseSafeDate(input?: Date | string | number): Date {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? new Date() : input;
  }
  if (typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return new Date();
    // Anchor calendar-only YYYY-MM-DD strings at noon IST so timezone conversion never shifts the day
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T12:00:00+05:30`
      : trimmed;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  return new Date();
}

export function getIstDateParts(input?: Date | string | number): IstDateParts {
  const base = parseSafeDate(input);
  const shifted = new Date(base.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const dayOfWeek = shifted.getUTCDay();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { year, month, day, hour, minute, second, dayOfWeek, isoDate, hhmm };
}

export function getIstIsoDate(offsetDays = 0): string {
  return getIstDateParts(Date.now() + offsetDays * 86_400_000).isoDate;
}

export function toIstIsoDate(isoOrDate: string): string {
  const trimmed = String(isoOrDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed.slice(0, 10);
  return getIstDateParts(parsed).isoDate;
}

export function getIstHour(): number {
  return getIstDateParts().hour;
}

export function getIstHHMM(): string {
  return getIstDateParts().hhmm;
}

export function getIstWeekDates(): Array<{ iso: string; label: string; isToday: boolean }> {
  const nowMs = Date.now();
  const todayParts = getIstDateParts(nowMs);
  const diffToMonday = todayParts.dayOfWeek === 0 ? -6 : 1 - todayParts.dayOfWeek;
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, idx) => {
    const iso = getIstIsoDate(diffToMonday + idx);
    return { iso, label, isToday: iso === todayParts.isoDate };
  });
}

export function formatIstTime(
  input: Date | string | number,
  options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
): string {
  const d = parseSafeDate(input);
  try {
    return d.toLocaleTimeString('en-IN', {
      ...options,
      timeZone: IST_TIME_ZONE,
    });
  } catch {
    return getIstDateParts(d).hhmm;
  }
}

export function formatIstDate(
  input: Date | string | number,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' },
  locale = 'en-IN'
): string {
  const d = parseSafeDate(input);
  try {
    return d.toLocaleDateString(locale, {
      ...options,
      timeZone: IST_TIME_ZONE,
    });
  } catch {
    return getIstDateParts(d).isoDate;
  }
}

export function formatIstDateTime(
  input: Date | string | number,
  options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  },
  locale = 'en-IN'
): string {
  const d = parseSafeDate(input);
  try {
    return d.toLocaleString(locale, {
      ...options,
      timeZone: IST_TIME_ZONE,
    });
  } catch {
    const p = getIstDateParts(d);
    return `${p.isoDate} ${p.hhmm} IST`;
  }
}

export function getIstTimeOfDayLabel(hour = getIstHour()): string {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'late night';
}

export function buildIstPromptClockLine(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const parts = getIstDateParts(d);
  const formatted = formatIstDateTime(
    d,
    {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    },
    'en-IN'
  );
  return `${formatted} IST (Asia/Kolkata, UTC+05:30) — time of day: ${getIstTimeOfDayLabel(parts.hour)}`;
}
