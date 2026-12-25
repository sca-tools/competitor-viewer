import { competitionMeta, competitionTable, empty, eventIcons, recordFacts, resultsTable, type Page } from "../components";
import { plural } from "../format";
import { h } from "../h";
import { WCA_SITE } from "../http";
import { countRecords, wcaIdOfKey } from "../model";
import type { TodayData } from "../today";
import { futureCompetitions, placeOf, type UpcomingData } from "../upcoming";

export function renderPerson(key: string, today: TodayData | null, upcoming: UpcomingData | null): Page {
  const current = (today?.competitions ?? []).flatMap((comp) =>
    comp.competitors.filter((p) => p.key === key).map((person) => ({ comp, person })),
  );
  const future = (upcoming ? futureCompetitions(upcoming) : []).flatMap((comp) =>
    comp.competitors.filter((p) => p.key === key).map((person) => ({ comp: { ...comp, place: placeOf(comp) }, eventIds: person.eventIds })),
  );
  const name = current[0]?.person.name ?? upcoming?.competitions.flatMap((c) => c.competitors).find((p) => p.key === key)?.name;
  const wcaId = wcaIdOfKey(key);
  const results = current.flatMap((c) => c.person.results);

  const page: Page = {
    title: name ?? wcaId ?? "Unknown competitor",
    facts: [
      wcaId ? h("a", { href: `${WCA_SITE}/persons/${wcaId}`, target: "_blank", rel: "noopener", title: "WCA profile" }, wcaId) : "Newcomer",
      ...(current.length ? [`${plural(results.length, "result")} today`, ...recordFacts(countRecords(results))] : []),
      future.length ? plural(future.length, "upcoming competition") : null,
    ],
    body: [],
  };
  if (!current.length && !future.length) {
    page.body = [empty("Not competing today and not registered for any upcoming competition.")];
    return page;
  }
  page.body = [
    ...current.map(({ comp, person }) =>
      h(
        "section",
        null,
        h(
          "div",
          { class: "section-head" },
          h("h2", null, comp.name),
          competitionMeta(comp, comp.live ? undefined : "no live results"),
        ),
        comp.live ? resultsTable(comp, [person], false) : eventIcons(person.pending.map((round) => round.eventId)),
      ),
    ),
    h(
      "section",
      null,
      h("div", { class: "section-head" }, h("h2", null, "Upcoming competitions")),
      future.length ? competitionTable(future) : h("div", { class: "section-head" }, empty("No upcoming registrations.")),
    ),
  ];
  return page;
}
