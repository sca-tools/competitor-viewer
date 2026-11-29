/** Today tab data: every ongoing competition with Austrians, from whichever source has its live results. */
import { localDate } from "./format";
import { todayCompetition, type TodayCompetition } from "./model";
import { loadWcaLive } from "./sources/wcaLive";
import { loadSiteLive } from "./sources/wcaSite";
import { placeOf, type UpcomingData } from "./upcoming";

export interface TodayData {
  fetchedAt: Date;
  competitions: TodayCompetition[];
}

export async function loadToday(upcoming: UpcomingData | null): Promise<TodayData> {
  const day = localDate();
  const listed = new Map((upcoming?.competitions ?? []).map((c) => [c.id, c]));
  const wcaLive = await loadWcaLive(day, (id) => listed.get(id)?.competitors ?? []);

  const fromWcaLive = wcaLive.competitions.map(({ base, snapshot }) => {
    const known = listed.get(base.id);
    return todayCompetition(known ? { ...base, place: placeOf(known) } : base, snapshot, []);
  });

  // Ongoing competitions not on WCA Live: live results from the WCA website where published, else registered events.
  const others = [...listed.values()].filter((c) => c.startDate <= day && c.endDate >= day && !wcaLive.ongoing.has(c.id));
  const fromSite = await Promise.all(
    others.map(async (c) => {
      const snapshot = c.scoretaking === "wca_live" || c.scoretaking === "external" ? null : await loadSiteLive(c.id, c.competitors);
      const base = { id: c.id, name: c.name, startDate: c.startDate, endDate: c.endDate, place: placeOf(c) };
      return todayCompetition(base, snapshot, c.competitors);
    }),
  );

  const competitions = [...fromWcaLive, ...fromSite].sort(
    (a, b) => Number(!a.live) - Number(!b.live) || b.competitors.length - a.competitors.length || a.name.localeCompare(b.name),
  );
  return { fetchedAt: new Date(), competitions };
}
