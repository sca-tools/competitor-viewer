import { empty, eventHead, peopleTable, stack, type Page } from "../components";
import { plural } from "../format";
import { futureCompetitions, placeOf, type UpcomingData } from "../upcoming";

export function renderUpcoming(data: UpcomingData, linked?: string): Omit<Page, "title"> {
  const comps = futureCompetitions(data);
  if (!comps.length) return { facts: [], body: [empty("No Austrians are registered for upcoming competitions.")] };
  const people = new Set(comps.flatMap((c) => c.competitors.map((p) => p.key)));
  const registrations = comps.reduce((n, c) => n + c.competitors.length, 0);
  const columns = comps.flatMap((c) => c.eventIds);
  return {
    facts: [`${plural(people.size, "Austrian")} registered`, plural(registrations, "registration")],
    body: [
      stack(
        comps.map((c) => ({
          comp: { ...c, place: placeOf(c) },
          count: c.competitors.length,
          detail: peopleTable(c.competitors, { columns, held: c.eventIds }),
        })),
        linked,
        eventHead(columns),
      ),
    ],
  };
}
