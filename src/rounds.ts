/** Which rounds a competitor still has to compete in, derived from WCA Live data. */
import { byEventOrder } from "./events";

export interface LiveRound {
  id: string;
  number: number;
  name: string;
  open: boolean;
  finished: boolean;
  /** sortBy: what the round ranks by, the average (or mean) or the best single. */
  format: { numberOfAttempts: number; sortBy: "average" | "best" };
}

export interface LiveCompetitionEvent {
  event: { id: string };
  rounds: LiveRound[];
}

/** Record tags as WCA Live sends them; CR is the continental record. */
export const RECORD_TAGS = ["WR", "CR", "NR", "PR"] as const;
export type RecordTag = (typeof RECORD_TAGS)[number];

/** A record tag from an API that sends plain strings; null when absent or not one of RECORD_TAGS. */
export const parseRecordTag = (tag: string | null | undefined): RecordTag | null => RECORD_TAGS.find((t) => t === tag) ?? null;

export interface LiveResult {
  ranking: number | null;
  best: number;
  average: number;
  singleRecordTag: RecordTag | null;
  averageRecordTag: RecordTag | null;
  advancing: boolean;
  advancingQuestionable: boolean;
  attempts: { result: number }[];
  round: { id: string };
}

export interface LiveAssignment {
  assignmentCode: string;
  activity: { activityCode: string; startTime: string };
}

export interface ScheduledActivity {
  activityCode: string;
  startTime: string;
}

/**
 * registered: the competitor is registered and the round is still ahead.
 * qualified: the competitor advanced from a finished round.
 * provisional: the competitor is in an advancing spot of a round that is still running.
 */
export type PendingStatus = "registered" | "qualified" | "provisional";

export interface PendingRound {
  eventId: string;
  /** Absent for a registered event when no round data is available. */
  roundName?: string;
  status: PendingStatus;
  /** The round is open on WCA Live right now. */
  open: boolean;
  startTime?: string;
  group?: string;
}

/** How long after its scheduled start a round without a result still counts as happening now. */
const LATE_AFTER_MS = 2 * 60 * 60 * 1000;
/** How long before its scheduled start an open round already counts as now. */
const NOW_BEFORE_MS = 30 * 60 * 1000;

/**
 * now: the round is open and starts within 30 minutes, has started, or has no scheduled time.
 * late: it started more than 2 hours ago and the competitor still has no result (shown muted, never as now).
 * ahead: anything else.
 */
export type RoundTiming = "now" | "late" | "ahead";

export function roundTiming(round: PendingRound, now: number): RoundTiming {
  const start = round.startTime ? Date.parse(round.startTime) : null;
  if (start != null && now - start > LATE_AFTER_MS) return "late";
  if (round.open && (start == null || start - now < NOW_BEFORE_MS)) return "now";
  return "ahead";
}

const codeMatches =(code: string, eventId: string, round: number) =>
  code === `${eventId}-r${round}` || code.startsWith(`${eventId}-r${round}-`);

/** Start time and group of a round for one competitor: own group assignment first, else the round's schedule. */
export function roundSlot(
  eventId: string,
  round: number,
  assignments: LiveAssignment[],
  schedule: ScheduledActivity[],
): { startTime?: string; group?: string } {
  const own = assignments
    .filter((a) => a.assignmentCode === "competitor" && codeMatches(a.activity.activityCode, eventId, round))
    .sort((a, b) => a.activity.startTime.localeCompare(b.activity.startTime))[0];
  if (own) {
    const group = own.activity.activityCode.match(/-g(\d+)/)?.[1];
    return { startTime: own.activity.startTime, group };
  }
  const slot = schedule
    .filter((a) => codeMatches(a.activityCode, eventId, round))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
  return { startTime: slot?.startTime };
}

/**
 * The next round per event that the competitor has still to compete in.
 * An event counts when the competitor is registered for it, has a result in it or has a competitor group in it
 * (staff assignments such as judging do not count).
 */
export function pendingRounds(
  events: LiveCompetitionEvent[],
  results: LiveResult[],
  registeredEventIds: Iterable<string>,
  assignments: LiveAssignment[],
  schedule: ScheduledActivity[],
): PendingRound[] {
  const byRound = new Map(results.map((r) => [r.round.id, r]));
  const registered = new Set(registeredEventIds);
  const pending: PendingRound[] = [];

  for (const ce of events) {
    const rounds = [...ce.rounds].sort((a, b) => a.number - b.number);
    const eventId = ce.event.id;
    const relevant =
      registered.has(eventId) ||
      rounds.some((r) => byRound.has(r.id)) ||
      assignments.some((a) => a.assignmentCode === "competitor" && a.activity.activityCode.startsWith(`${eventId}-`));
    if (!relevant) continue;

    let status: PendingStatus = "registered";
    for (const round of rounds) {
      const result = byRound.get(round.id);
      if (result && result.attempts.length > 0) {
        // Rankings only fall as more results come in, so not advancing now means out.
        if (!result.advancing) break;
        status = round.finished ? "qualified" : "provisional";
        continue;
      }
      if (!result && round.finished) break;
      if (result && round.number > 1) status = "qualified";
      pending.push({
        eventId,
        roundName: round.name,
        status,
        open: round.open && !round.finished,
        ...roundSlot(eventId, round.number, assignments, schedule),
      });
      break;
    }
  }

  return pending.sort(
    (a, b) => (a.startTime ?? "￿").localeCompare(b.startTime ?? "￿") || byEventOrder(a.eventId, b.eventId),
  );
}
