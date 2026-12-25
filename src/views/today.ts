import { empty, recordFacts, stack, todayDetail, type Page } from "../components";
import { plural } from "../format";
import { countRecords } from "../model";
import type { TodayData } from "../today";

export function renderToday({ competitions }: TodayData, linked?: string): Omit<Page, "title"> {
  if (!competitions.length) return { facts: [], body: [empty("No Austrians are competing today.")] };
  const competitors = competitions.flatMap((c) => c.competitors);
  const people = new Set(competitors.map((p) => p.key));
  const results = competitors.flatMap((p) => p.results);
  const pending = competitors.reduce((n, p) => n + p.pending.length, 0);
  return {
    facts: [
      `${plural(people.size, "Austrian")} competing`,
      plural(results.length, "result"),
      `${plural(pending, "round")} to come`,
      ...recordFacts(countRecords(results)),
    ],
    body: [
      stack(
        competitions.map((comp) => ({
          comp,
          count: comp.competitors.length,
          note: comp.live ? undefined : "no live results",
          detail: todayDetail(comp),
        })),
        linked,
      ),
    ],
  };
}
