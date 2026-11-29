/**
 * Live results published on the WCA website itself (competitions whose scoretaking software is "internal"),
 * at worldcubeassociation.org/competitions/{id}/live. Mapped onto the same shapes as WCA Live.
 *
 * GET /api/v1/competitions/{id}/live/rounds            rounds with state (pending | ready | open | locked)
 * GET /api/v1/competitions/{id}/live/rounds/{roundId}  competitors and results of one round
 * GET /api/v0/competitions/{id}/wcif/public            registrations, schedule and group assignments
 *
 * The mapping (roundsToFetch, siteSnapshot) is pure; loadSiteLive at the bottom does the fetching.
 */
import { CACHE_TTL } from "../cache";
import { cachedWcaJson, HttpError, WCA_API, WCA_SITE, wcaJson } from "../http";
import { COUNTRY, personKey, roundName, type LiveSnapshot } from "../model";
import { parseRecordTag, type LiveAssignment, type LiveCompetitionEvent, type LiveResult, type ScheduledActivity } from "../rounds";
import type { UpcomingCompetitor } from "../upcoming";

/* ---------- API shapes ---------- */

export interface SiteRound {
  id: string;
  /** a: average of 5, m: mean of 3, 5/3/2/1: best of n. */
  format: string;
  /** pending: waiting for the previous round; ready: can be opened; open: running; locked: finished. */
  state: "pending" | "ready" | "open" | "locked";
}

export interface SiteResult {
  global_pos: number | null;
  registration_id: number;
  best: number;
  average: number;
  single_record_tag: string | null;
  average_record_tag: string | null;
  advancing: boolean;
  advancing_questionable: boolean;
  attempts: { attempt_number: number; value: number }[];
  round_wcif_id?: string;
}

export interface SiteRoundDetail {
  id: string;
  competitors: { id: number; user_id: number }[];
  results: SiteResult[];
}

interface WcifActivity {
  id: number;
  activityCode: string;
  startTime: string;
  childActivities?: WcifActivity[];
}

interface WcifAssignment {
  activityId: number;
  assignmentCode: string;
}

interface WcifPerson {
  name: string;
  registrantId: number | null;
  wcaUserId: number;
  wcaId: string | null;
  countryIso2: string;
  registration: { eventIds: string[]; status: string; isCompeting?: boolean } | null;
  assignments?: WcifAssignment[];
}

export interface Wcif {
  persons: WcifPerson[];
  events: { id: string; rounds: { id: string; results?: { personId: number }[] }[] }[];
  schedule: { venues: { timezone: string; rooms: { activities: WcifActivity[] }[] }[] };
}

/** What is known about a competition before its round results are fetched. */
export interface SiteData {
  competitionId: string;
  rounds: SiteRound[];
  /** Null when the WCIF could not be read. */
  wcif: Wcif | null;
  /** From upcoming.json; stands in for the competitors when there is no WCIF. */
  registered: UpcomingCompetitor[];
}

/* ---------- Mapping (pure) ---------- */

/** Attempts per round format: average of 5, mean of 3, best of 5/3/2/1. */
const ATTEMPTS: Record<string, number> = { a: 5, m: 3, "5": 5, "3": 3, "2": 2, "1": 1 };

/** "333oh-r2" → event "333oh", round 2. */
function parseRoundId(id: string): { eventId: string; number: number } | null {
  const m = id.match(/^(.+)-r(\d+)$/);
  return m ? { eventId: m[1], number: Number(m[2]) } : null;
}

/** Austrians competing: accepted, competing registrations in the WCIF, else the registrations from upcoming.json. */
function competitors({ wcif, registered }: SiteData) {
  if (!wcif) return registered.map((p) => ({ ...p, assignments: [] as WcifAssignment[] }));
  return wcif.persons
    .filter((p) => p.countryIso2 === COUNTRY && p.registration?.status === "accepted" && p.registration.isCompeting !== false)
    .map((p) => ({
      key: personKey(p.wcaId, p.wcaUserId),
      userId: p.wcaUserId,
      wcaId: p.wcaId,
      name: p.name,
      eventIds: p.registration!.eventIds,
      assignments: p.assignments ?? [],
    }));
}

/**
 * The rounds whose results are needed: open or locked rounds of events an Austrian is registered for.
 * A locked round is skipped when the WCIF (attempts, but no record tags or advancing) shows no Austrian in it.
 */
export function roundsToFetch(data: SiteData): SiteRound[] {
  const { wcif } = data;
  const wanted = new Set(competitors(data).flatMap((p) => p.eventIds));
  const localIds = new Set(
    (wcif?.persons ?? []).filter((p) => p.countryIso2 === COUNTRY && p.registrantId != null).map((p) => p.registrantId),
  );
  const wcifResults = new Map((wcif?.events ?? []).flatMap((e) => e.rounds.map((r) => [r.id, r.results ?? []] as const)));
  const hasLocal = (roundId: string) => !wcif || (wcifResults.get(roundId) ?? []).some((r) => localIds.has(r.personId));
  return data.rounds.filter((r) => {
    const parsed = parseRoundId(r.id);
    return parsed && wanted.has(parsed.eventId) && (r.state === "open" || (r.state === "locked" && hasLocal(r.id)));
  });
}

/** Rounds grouped into events, with WCA round names. */
function toEvents(rounds: SiteRound[]): LiveCompetitionEvent[] {
  const byEvent = new Map<string, { round: SiteRound; number: number }[]>();
  for (const round of rounds) {
    const parsed = parseRoundId(round.id);
    if (!parsed) continue;
    const list = byEvent.get(parsed.eventId) ?? [];
    list.push({ round, number: parsed.number });
    byEvent.set(parsed.eventId, list);
  }
  return [...byEvent.entries()].map(([id, list]) => ({
    event: { id },
    rounds: list.map(({ round, number }) => ({
      id: round.id,
      number,
      name: roundName(number, list.length),
      open: round.state === "open",
      finished: round.state === "locked",
      format: { numberOfAttempts: ATTEMPTS[round.format] ?? 5, sortBy: round.format === "a" || round.format === "m" ? "average" : "best" },
    })),
  }));
}

const toResult = (r: SiteResult, round: SiteRound): LiveResult => ({
  ranking: r.global_pos,
  best: r.best,
  average: r.average,
  singleRecordTag: parseRecordTag(r.single_record_tag),
  averageRecordTag: parseRecordTag(r.average_record_tag),
  advancing: r.advancing,
  // Once a round is locked its advancing places are final.
  advancingQuestionable: r.advancing_questionable && round.state !== "locked",
  attempts: [...r.attempts].sort((a, b) => a.attempt_number - b.attempt_number).map((a) => ({ result: a.value })),
  round: { id: r.round_wcif_id ?? round.id },
});

function flattenActivities(activities: WcifActivity[]): WcifActivity[] {
  return activities.flatMap((a) => [a, ...flattenActivities(a.childActivities ?? [])]);
}

/**
 * The competition's live data, or null when it has no rounds or no Austrians.
 * `details` holds the results of the rounds roundsToFetch picked, by round id (missing where a fetch failed).
 */
export function siteSnapshot(data: SiteData, details: Map<string, SiteRoundDetail>): LiveSnapshot | null {
  const events = toEvents(data.rounds);
  const people = competitors(data);
  if (!events.length || !people.length) return null;

  const activities = flattenActivities(data.wcif?.schedule.venues.flatMap((v) => v.rooms.flatMap((r) => r.activities)) ?? []);
  const activityById = new Map(activities.map((a) => [a.id, a]));

  const resultsByUser = new Map<number, LiveResult[]>();
  for (const round of data.rounds) {
    const detail = details.get(round.id);
    if (!detail) continue;
    const userOf = new Map(detail.competitors.map((c) => [c.id, c.user_id]));
    for (const r of detail.results) {
      const userId = userOf.get(r.registration_id);
      if (userId == null) continue;
      resultsByUser.set(userId, [...(resultsByUser.get(userId) ?? []), toResult(r, round)]);
    }
  }

  const url = `${WCA_SITE}/competitions/${encodeURIComponent(data.competitionId)}/live`;
  return {
    live: { label: "Live results", url, roundUrl: (roundId) => `${url}/rounds/${encodeURIComponent(roundId)}` },
    timezone: data.wcif?.schedule.venues[0]?.timezone,
    events,
    schedule: activities.map((a): ScheduledActivity => ({ activityCode: a.activityCode, startTime: a.startTime })),
    entrants: people.map((p) => ({
      key: p.key,
      name: p.name,
      wcaId: p.wcaId,
      eventIds: p.eventIds,
      results: resultsByUser.get(p.userId) ?? [],
      assignments: p.assignments.flatMap((a): LiveAssignment[] => {
        const activity = activityById.get(a.activityId);
        return activity ? [{ assignmentCode: a.assignmentCode, activity: { activityCode: activity.activityCode, startTime: activity.startTime } }] : [];
      }),
    })),
  };
}

/* ---------- Fetching ---------- */

/** Competitions that answered that they do not publish live results here, with the time they answered. */
const unavailable = new Map<string, number>();

/** When each round URL was first seen locked: a copy fetched before then may lack the last results. */
const lockedSince = new Map<string, number>();

const liveBase = (competitionId: string) => `${WCA_API}/v1/competitions/${encodeURIComponent(competitionId)}/live`;

/** The competition's rounds, or null when it does not publish live results here (remembered for a while) or cannot be reached. */
async function liveRounds(competitionId: string): Promise<SiteRound[] | null> {
  const seen = unavailable.get(competitionId);
  if (seen && Date.now() - seen < CACHE_TTL) return null;
  try {
    return (await wcaJson<{ rounds?: SiteRound[] }>(`${liveBase(competitionId)}/rounds`)).rounds ?? [];
  } catch (e) {
    if (e instanceof HttpError && e.status < 500 && e.status !== 429) unavailable.set(competitionId, Date.now());
    return null;
  }
}

const wcif = (competitionId: string): Promise<Wcif | null> =>
  cachedWcaJson<Wcif>(`${WCA_API}/v0/competitions/${encodeURIComponent(competitionId)}/wcif/public`).catch(() => null);

/** Round results: open rounds are always fetched again, locked rounds are cached once fetched after locking. */
function roundDetail(competitionId: string, round: SiteRound): Promise<SiteRoundDetail | null> {
  const url = `${liveBase(competitionId)}/rounds/${encodeURIComponent(round.id)}`;
  let newerThan = Date.now();
  if (round.state === "locked") {
    newerThan = lockedSince.get(url) ?? newerThan;
    lockedSince.set(url, newerThan);
  }
  return cachedWcaJson<SiteRoundDetail>(url, { newerThan }).catch(() => null);
}

/**
 * Live data of one competition from the WCA website, or null when it publishes no live results there.
 * `registered` (from upcoming.json) stands in for the competitors when the WCIF cannot be read.
 */
export async function loadSiteLive(competitionId: string, registered: UpcomingCompetitor[]): Promise<LiveSnapshot | null> {
  const rounds = await liveRounds(competitionId);
  if (!rounds?.length) return null;
  const data: SiteData = { competitionId, rounds, wcif: await wcif(competitionId), registered };
  const wanted = roundsToFetch(data);
  const fetched = await Promise.all(wanted.map((r) => roundDetail(competitionId, r)));
  const details = new Map<string, SiteRoundDetail>();
  for (const [i, round] of wanted.entries()) {
    const detail = fetched[i];
    if (detail) details.set(round.id, detail);
  }
  return siteSnapshot(data, details);
}
