import { competitionHead, competitorBlock, empty, stats } from "../components";
import { plural } from "../format";
import { h } from "../h";
import { countRecords, type TodayCompetition } from "../model";
import type { TodayData } from "../today";

function todaySection(comp: TodayCompetition): HTMLElement {
  return h(
    "section",
    { id: `c-${comp.id}` },
    competitionHead(comp, comp.competitors.length, comp.live ? undefined : "no live results"),
    comp.competitors.map((p) => competitorBlock(comp, p)),
  );
}

export function renderToday(data: TodayData): Node[] {
  const comps = data.competitions;
  if (!comps.length) return [h("section", null, empty("No Austrians are competing today."))];
  const people = new Set(comps.flatMap((c) => c.competitors.map((p) => p.key)));
  const rows = comps.flatMap((c) => c.competitors.flatMap((p) => p.results));
  const pending = comps.reduce((n, c) => n + c.competitors.reduce((m, p) => m + p.pending.length, 0), 0);
  const rec = countRecords(rows);
  const records = rec.WR + rec.CR + rec.NR;
  return [
    h(
      "section",
      { class: "summary" },
      stats([
        { label: "Competitions", value: comps.length },
        { label: "Austrians competing", value: people.size },
        { label: "Results", value: rows.length, note: `${plural(pending, "round")} to come` },
        { label: "Personal records", value: rec.PR },
        {
          label: "Records",
          value: records,
          note: records ? [`${rec.NR} NR`, rec.CR ? `${rec.CR} ER` : "", rec.WR ? `${rec.WR} WR` : ""].filter(Boolean).join(" · ") : undefined,
        },
      ]),
    ),
    ...comps.map(todaySection),
  ];
}
