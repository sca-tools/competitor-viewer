import { competitionHead, competitorBlock, empty, eventIcon, stats } from "../components";
import { byEventOrder } from "../events";
import { formatDateRange, plural } from "../format";
import { h } from "../h";
import { WCA_SITE } from "../http";
import { countRecords, wcaIdOfKey } from "../model";
import type { TodayData } from "../today";
import { futureCompetitions, placeOf, type UpcomingData } from "../upcoming";

export function renderPerson(key: string, today: TodayData | null, upcoming: UpcomingData | null): Node[] {
  const current = (today?.competitions ?? []).flatMap((comp) =>
    comp.competitors.filter((p) => p.key === key).map((person) => ({ comp, person })),
  );
  const future = (upcoming ? futureCompetitions(upcoming) : []).flatMap((comp) =>
    comp.competitors.filter((p) => p.key === key).map((person) => ({ comp, person })),
  );
  const name = current[0]?.person.name ?? future[0]?.person.name;
  const wcaId = wcaIdOfKey(key);
  const rows = current.flatMap((c) => c.person.results);
  const rec = countRecords(rows);

  const head = h(
    "section",
    { class: "profile" },
    h(
      "div",
      { class: "section-head" },
      h(
        "div",
        null,
        h("h2", null, name ?? wcaId ?? "Unknown competitor"),
        h("div", { class: "meta" }, wcaId ?? "Newcomer"),
      ),
      h(
        "div",
        { class: "links" },
        wcaId ? h("a", { href: `${WCA_SITE}/persons/${wcaId}`, target: "_blank", rel: "noopener" }, "WCA profile ↗") : null,
      ),
    ),
    stats([
      { label: "Competing today", value: current.length, note: current.map((c) => c.comp.name).join(", ") || undefined },
      { label: "Results today", value: rows.length },
      { label: "Personal records today", value: rec.PR },
      { label: "Upcoming competitions", value: future.length, note: future[0] ? `next ${formatDateRange(future[0].comp.startDate, future[0].comp.endDate)}` : undefined },
    ]),
  );

  if (!name) return [head, h("section", null, empty("Not competing today and not registered for any upcoming competition."))];

  return [
    head,
    ...current.map(({ comp, person }) =>
      h("section", null, competitionHead(comp), competitorBlock(comp, person, false)),
    ),
    h(
      "section",
      null,
      h("h2", null, "Upcoming competitions"),
      future.length
        ? h(
            "div",
            { class: "table-scroll" },
            h(
              "table",
              { class: "upcoming" },
              h("thead", null, h("tr", null, h("th", null, "Competition"), h("th", null, "Date"), h("th", null, "Place"), h("th", null, "Events"))),
              h(
                "tbody",
                null,
                future.map(({ comp, person }) =>
                  h(
                    "tr",
                    null,
                    h("td", null, h("a", { href: `#/upcoming#c-${comp.id}` }, comp.name)),
                    h("td", { class: "nowrap" }, formatDateRange(comp.startDate, comp.endDate)),
                    h("td", null, placeOf(comp)),
                    h("td", { title: plural(person.eventIds.length, "event") }, h("div", { class: "icons" }, [...person.eventIds].sort(byEventOrder).map((e) => eventIcon(e)))),
                  ),
                ),
              ),
            ),
          )
        : empty("No upcoming registrations."),
    ),
  ];
}
