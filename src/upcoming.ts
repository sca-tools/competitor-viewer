/** Austrians registered for ongoing and future competitions, precomputed by scripts/build-data.ts into upcoming.json. */
import { countryName, localDate } from "./format";
import { personKey } from "./model";
import type { UpcomingFile, UpcomingFileCompetition, UpcomingFileCompetitor } from "./upcomingFile";

/** A competitor from upcoming.json with their person key, so it is also a Registrant. */
export type UpcomingCompetitor = UpcomingFileCompetitor & { key: string };
export type UpcomingCompetition = UpcomingFileCompetition<UpcomingCompetitor>;
export type UpcomingData = UpcomingFile<UpcomingCompetitor>;

export async function loadUpcoming(): Promise<UpcomingData> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/upcoming.json`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Registration data missing (${res.status}). Run "npm run data".`);
  const file: UpcomingFile = await res.json();
  return {
    ...file,
    competitions: file.competitions.map((c) => ({
      ...c,
      competitors: c.competitors.map((p) => ({ ...p, key: personKey(p.wcaId, p.userId) })),
    })),
  };
}

/** Competitions that have not started yet, by start date. */
export const futureCompetitions = (data: UpcomingData): UpcomingCompetition[] =>
  data.competitions
    .filter((c) => c.startDate > localDate())
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name));

export const placeOf = (c: UpcomingCompetition): string =>
  /^X[A-Z]$/.test(c.countryIso2) ? c.city : `${c.city}, ${countryName(c.countryIso2)}`;
