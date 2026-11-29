import { competitionHead, empty, registrationTable, stats } from "../components";
import { byEventOrder } from "../events";
import { formatDateRange } from "../format";
import { h } from "../h";
import { futureCompetitions, placeOf, type UpcomingData } from "../upcoming";

export function renderUpcoming(data: UpcomingData): Node[] {
  const comps = futureCompetitions(data);
  if (!comps.length) return [h("section", null, empty("No Austrians are registered for upcoming competitions."))];
  const people = new Set(comps.flatMap((c) => c.competitors.map((p) => p.key)));
  const registrations = comps.reduce((n, c) => n + c.competitors.length, 0);
  const next = comps[0];
  return [
    h(
      "section",
      { class: "summary" },
      stats([
        { label: "Competitions", value: comps.length },
        { label: "Austrians registered", value: people.size },
        { label: "Registrations", value: registrations },
        { label: "Next competition", value: formatDateRange(next.startDate, next.startDate).replace(/ \d{4}$/, ""), note: next.name },
      ]),
    ),
    ...comps.map((c) =>
      h(
        "section",
        { id: `c-${c.id}` },
        competitionHead({ ...c, place: placeOf(c) }, c.competitors.length),
        registrationTable([...c.eventIds].sort(byEventOrder), c.competitors),
      ),
    ),
  ];
}
