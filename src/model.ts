/** The Today view model, shared by both live-result sources (WCA Live and the WCA website's own live results). */
import { byEventOrder } from "./events";
import {
  pendingRounds,
  type LiveAssignment,
  type LiveCompetitionEvent,
  type LiveResult,
  type PendingRound,
  type RecordTag,
  type ScheduledActivity,
} from "./rounds";

/** The country whose competitors the site follows (citizenship as recorded by the WCA). */
export const COUNTRY = "AT";

/** A competitor as every view knows them. `key` identifies them in profile URLs. */
export interface Person {
  key: string;
  name: string;
  wcaId: string | null;
}

/** A person with the events they are registered for. */
export interface Registrant extends Person {
  eventIds: string[];
}

/** A stable key for a person: WCA ID, or the WCA user id for newcomers. */
export const personKey = (wcaId: string | null | undefined, userId: number): string => wcaId || `u${userId}`;

/** The WCA ID in a person key, or null for a newcomer's `u{userId}` key. */
export const wcaIdOfKey = (key: string): string | null => (key.startsWith("u") ? null : key);

export interface ResultRow {
  eventId: string;
  roundId: string;
  roundName: string;
  roundNumber: number;
  numberOfAttempts: number;
  /** What the round ranks by; that value is shown in bold. */
  sortBy: "average" | "best";
  result: LiveResult;
}

export interface TodayCompetitor extends Person {
  results: ResultRow[];
  pending: PendingRound[];
}

/** Where a competition's live results are published. */
export interface LiveSource {
  label: string;
  url: string;
  roundUrl: (roundId: string) => string;
}

/** What every competition shows in its heading, whichever source it comes from. */
export interface CompetitionBase {
  /** WCA competition id. */
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  place: string;
}

export interface TodayCompetition extends CompetitionBase {
  /** Absent when no live results are available. */
  live?: LiveSource;
  timezone?: string;
  competitors: TodayCompetitor[];
}

/** One competitor's raw live data from a source. */
export interface LiveEntrant extends Registrant {
  results: LiveResult[];
  assignments: LiveAssignment[];
}

/** A competition's live data as a source delivers it, before it becomes a TodayCompetition. */
export interface LiveSnapshot {
  live: LiveSource;
  timezone?: string;
  events: LiveCompetitionEvent[];
  schedule: ScheduledActivity[];
  entrants: LiveEntrant[];
}

/**
 * The one place a TodayCompetition is built: from a source's live data, or, when there is none,
 * from the registrations (registered events only).
 */
export function todayCompetition(base: CompetitionBase, snapshot: LiveSnapshot | null, registered: Registrant[]): TodayCompetition {
  const competitors = snapshot ? snapshot.entrants.map((e) => liveCompetitor(e, snapshot)) : registered.map(registrationOnly);
  return {
    ...base,
    live: snapshot?.live,
    timezone: snapshot?.timezone,
    competitors: competitors.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** WCA round names by position: First Round, Second Round, Semi Final, Final. */
export function roundName(number: number, total: number): string {
  if (number === total) return "Final";
  if (number === 1) return "First Round";
  if (number === 2) return "Second Round";
  if (number === total - 1) return "Semi Final";
  return `Round ${number}`;
}

/** Number of record tags of each kind in a set of results. */
export function countRecords(rows: ResultRow[]): Record<RecordTag, number> {
  const counts = { WR: 0, CR: 0, NR: 0, PR: 0 };
  for (const { result } of rows) {
    for (const tag of [result.singleRecordTag, result.averageRecordTag]) if (tag) counts[tag]++;
  }
  return counts;
}

/** One competitor's result rows and rounds still to come. */
function liveCompetitor(entrant: LiveEntrant, { events, schedule }: LiveSnapshot): TodayCompetitor {
  const roundIndex = new Map(events.flatMap((ce) => ce.rounds.map((round) => [round.id, { ce, round }] as const)));
  const rows: ResultRow[] = entrant.results
    .filter((r) => r.attempts.length > 0 && roundIndex.has(r.round.id))
    .map((r) => {
      const { ce, round } = roundIndex.get(r.round.id)!;
      return {
        eventId: ce.event.id,
        roundId: round.id,
        roundName: round.name,
        roundNumber: round.number,
        numberOfAttempts: Math.max(round.format.numberOfAttempts, r.attempts.length),
        sortBy: round.format.sortBy,
        result: r,
      };
    })
    .sort((a, b) => byEventOrder(a.eventId, b.eventId) || a.roundNumber - b.roundNumber);
  return {
    key: entrant.key,
    name: entrant.name,
    wcaId: entrant.wcaId,
    results: rows,
    pending: pendingRounds(events, entrant.results, entrant.eventIds, entrant.assignments, schedule),
  };
}

/** A competitor with no live data: the registered events. */
function registrationOnly({ key, name, wcaId, eventIds }: Registrant): TodayCompetitor {
  return {
    key,
    name,
    wcaId,
    results: [],
    pending: [...eventIds].sort(byEventOrder).map((eventId) => ({ eventId, status: "registered" as const, open: false })),
  };
}
