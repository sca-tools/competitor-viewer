/**
 * Live results from WCA Live (live.worldcubeassociation.org), queried with GraphQL.
 * Aliases batch many competitions or persons into one request.
 */
import { cached } from "../cache";
import { addDays } from "../format";
import { COUNTRY, personKey, type CompetitionBase, type LiveSnapshot } from "../model";
import type { LiveAssignment, LiveCompetitionEvent, LiveResult, ScheduledActivity } from "../rounds";
import type { UpcomingCompetitor } from "../upcoming";

const LIVE_API = "https://live.worldcubeassociation.org/api";
const LIVE_SITE = "https://live.worldcubeassociation.org";

interface LiveCompetitionSummary {
  id: string;
  name: string;
  wcaId: string;
  startDate: string;
  endDate: string;
}

interface LivePerson {
  id: string;
  name: string;
  wcaId: string | null;
  wcaUserId: number;
  country: { iso2: string };
}

interface LivePersonDetail extends LivePerson {
  results: LiveResult[];
  assignments: LiveAssignment[];
}

interface LiveCompetitionDetail {
  id: string;
  name: string;
  wcaId: string;
  startDate: string;
  endDate: string;
  venues: { name: string; timezone: string; country: { iso2: string; name: string }; rooms: { activities: ScheduledActivity[] }[] }[];
  competitionEvents: LiveCompetitionEvent[];
}

async function gql<T>(query: string): Promise<T> {
  const res = await fetch(LIVE_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`WCA Live answered ${res.status}`);
  const body = await res.json();
  if (body.errors?.length) throw new Error(`WCA Live: ${body.errors[0].message}`);
  return body.data as T;
}

const str = (s: string) => JSON.stringify(s);

/** Ongoing WCA Live competitions on a day, and their Austrians. Competitor lists change rarely, so this is cached. */
const ongoingWithAustrians = cached(async (day: string) => {
  const { competitions } = await gql<{ competitions: LiveCompetitionSummary[] }>(
    `{ competitions(from: ${str(addDays(day, -14))}, limit: 2000) { id name wcaId startDate endDate } }`,
  );
  const comps = competitions.filter((c) => c.startDate <= day && c.endDate >= day);
  const people = new Map<string, LivePerson[]>();
  if (comps.length) {
    const data = await gql<Record<string, { competitors: LivePerson[] }>>(
      `{ ${comps
        .map((c) => `c${c.id}: competition(id: ${str(c.id)}) { competitors { id name wcaId wcaUserId country { iso2 } } }`)
        .join(" ")} }`,
    );
    for (const c of comps) {
      const locals = (data[`c${c.id}`]?.competitors ?? []).filter((p) => p.country.iso2 === COUNTRY);
      if (locals.length) people.set(c.id, locals);
    }
  }
  return { comps, people };
});

const ROUND_FIELDS = "id number name open finished format { numberOfAttempts sortBy }";
const RESULT_FIELDS =
  "ranking best average singleRecordTag averageRecordTag advancing advancingQuestionable attempts { result } round { id }";

export interface WcaLiveToday {
  /** WCA ids of every competition running on WCA Live today, with or without Austrians. */
  ongoing: Set<string>;
  /** Competitions with Austrians. `place` is the venue's country. */
  competitions: { base: CompetitionBase; snapshot: LiveSnapshot }[];
}

/**
 * Today's WCA Live competitions with Austrians. WCA Live only knows rounds that have started, so the registered
 * events come from `registered` (upcoming.json, by WCA competition id); a competitor missing there still shows
 * results and the rounds of their group assignments.
 */
export async function loadWcaLive(day: string, registered: (wcaCompetitionId: string) => UpcomingCompetitor[]): Promise<WcaLiveToday> {
  const { comps, people } = await ongoingWithAustrians(day);
  const ongoing = new Set(comps.map((c) => c.wcaId));
  const wanted = comps.filter((c) => people.has(c.id));
  if (!wanted.length) return { ongoing, competitions: [] };

  const parts: string[] = [];
  for (const c of wanted) {
    parts.push(
      `c${c.id}: competition(id: ${str(c.id)}) { id name wcaId startDate endDate
        venues { name timezone country { iso2 name } rooms { activities { activityCode startTime } } }
        competitionEvents { event { id } rounds { ${ROUND_FIELDS} } } }`,
    );
    for (const p of people.get(c.id)!) {
      parts.push(
        `p${p.id}: person(id: ${str(p.id)}) { id name wcaId wcaUserId country { iso2 }
          results { ${RESULT_FIELDS} }
          assignments { assignmentCode activity { activityCode startTime } } }`,
      );
    }
  }
  const data = await gql<Record<string, LiveCompetitionDetail | LivePersonDetail>>(`{ ${parts.join("\n")} }`);

  const competitions = wanted.map((summary) => {
    const comp = data[`c${summary.id}`] as LiveCompetitionDetail;
    const eventsOf = new Map(registered(comp.wcaId).map((r) => [r.userId, r.eventIds]));
    const venue = comp.venues[0];
    const base: CompetitionBase = {
      id: comp.wcaId,
      name: comp.name,
      startDate: comp.startDate,
      endDate: comp.endDate,
      place: venue?.country.name ?? "",
    };
    const snapshot: LiveSnapshot = {
      live: {
        label: "WCA Live",
        url: `${LIVE_SITE}/competitions/${comp.id}`,
        roundUrl: (roundId) => `${LIVE_SITE}/competitions/${comp.id}/rounds/${roundId}`,
      },
      timezone: venue?.timezone,
      events: comp.competitionEvents,
      schedule: comp.venues.flatMap((v) => v.rooms.flatMap((r) => r.activities)),
      entrants: people.get(summary.id)!.map((p) => {
        const detail = data[`p${p.id}`] as LivePersonDetail;
        return {
          key: personKey(p.wcaId, p.wcaUserId),
          name: p.name,
          wcaId: p.wcaId,
          eventIds: eventsOf.get(p.wcaUserId) ?? [],
          results: detail.results,
          assignments: detail.assignments,
        };
      }),
    };
    return { base, snapshot };
  });
  return { ongoing, competitions };
}
