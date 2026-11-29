/** Formatting of WCA attempt results, dates and places. */

const pad = (n: number) => String(n).padStart(2, "0");

/** Centiseconds as WCA Live shows them: 56.39, 1:05.59, 1:02:03.45. */
export function formatCentis(centis: number): string {
  const totalSeconds = Math.floor(centis / 100);
  const cs = centis % 100;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(cs)}`;
  if (minutes > 0) return `${minutes}:${pad(seconds)}.${pad(cs)}`;
  return `${seconds}.${pad(cs)}`;
}

/** Multi-blind value 0DDTTTTTMM as "solved/attempted mm:ss". */
export function formatMultiBlind(value: number): string {
  const missed = value % 100;
  const seconds = Math.floor(value / 100) % 100000;
  const points = 99 - (Math.floor(value / 1e7) % 100);
  const solved = points + missed;
  const attempted = solved + missed;
  const time =
    seconds === 99999
      ? "?:??"
      : seconds >= 3600
        ? `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`
        : `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
  return `${solved}/${attempted} ${time}`;
}

/** An attempt result (single or average) for an event; empty string when not entered. */
export function formatResult(value: number | null | undefined, eventId: string, kind: "single" | "average" = "single"): string {
  if (value == null || value === 0) return "";
  if (value === -1) return "DNF";
  if (value === -2) return "DNS";
  if (eventId === "333fm") return kind === "average" ? (value / 100).toFixed(2) : String(value);
  if (eventId === "333mbf") return formatMultiBlind(value);
  return formatCentis(value);
}

/** Today's date in the viewer's time zone as YYYY-MM-DD. */
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "21 Nov 2026" or "21 – 22 Nov 2026" or "30 Nov – 1 Dec 2026". */
export function formatDateRange(start: string, end: string): string {
  const s = new Date(`${start}T12:00:00`);
  const e = new Date(`${end}T12:00:00`);
  if (start === end) return dayMonthYear.format(s);
  if (s.getFullYear() !== e.getFullYear()) return `${dayMonthYear.format(s)} – ${dayMonthYear.format(e)}`;
  if (s.getMonth() === e.getMonth()) return `${s.getDate()} – ${dayMonthYear.format(e)}`;
  return `${dayMonth.format(s)} – ${dayMonthYear.format(e)}`;
}

/** Start time of an activity in the venue's time zone: "10:30", or "Sun 10:30" for multi-day competitions. */
export function formatTime(iso: string, timeZone: string | undefined, withWeekday: boolean): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    ...(withWeekday ? { weekday: "short" } : {}),
  }).format(new Date(iso));
}

const regions = new Intl.DisplayNames(["en"], { type: "region" });

export function countryName(iso2: string | undefined | null): string {
  if (!iso2) return "";
  if (/^X[A-Z]$/.test(iso2)) return "Multiple countries";
  try {
    return regions.of(iso2) ?? iso2;
  } catch {
    return iso2;
  }
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
