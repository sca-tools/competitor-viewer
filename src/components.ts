/** Shared UI pieces: stat tiles, competition headings, results tables in the WCA Live layout, pending rounds, event icons. */
import { eventIconClass, eventName } from "./events";
import { formatDateRange, formatResult, formatTime, plural } from "./format";
import { h } from "./h";
import { WCA_SITE } from "./http";
import type { CompetitionBase, LiveSource, Registrant, ResultRow, TodayCompetition, TodayCompetitor } from "./model";
import { roundTiming, type PendingRound, type PendingStatus, type RecordTag, type RoundTiming } from "./rounds";

/** The continental record of Austrian competitors is the European record. */
const RECORD_LABEL: Record<RecordTag, string> = { WR: "WR", CR: "ER", NR: "NR", PR: "PR" };
const RECORD_TITLE: Record<RecordTag, string> = {
  WR: "World record",
  CR: "Continental record",
  NR: "National record",
  PR: "Personal record",
};

export function stats(tiles: { label: string; value: string | number; note?: string }[]): HTMLElement {
  return h(
    "div",
    { class: "stats" },
    tiles.map((t) =>
      h(
        "div",
        { class: "stat" },
        h("div", { class: "stat-label" }, t.label),
        h("div", { class: "stat-value" }, typeof t.value === "number" ? t.value.toLocaleString("en") : t.value),
        t.note ? h("div", { class: "stat-note" }, t.note) : null,
      ),
    ),
  );
}

export const empty = (text: string) => h("p", { class: "empty" }, text);
export const notice = (text: string) => h("p", { class: "notice", role: "status" }, text);

export function eventIcon(eventId: string, withTitle = true): HTMLElement {
  return h("span", {
    class: `cubing-icon ${eventIconClass(eventId)} event-icon`,
    title: withTitle ? eventName(eventId) : null,
    "aria-label": eventName(eventId),
    role: "img",
  });
}

/** A competition's heading: name, dates, place, optional count and note, and links to its live results and WCA page. */
export function competitionHead(
  comp: CompetitionBase & { live?: LiveSource },
  count?: number,
  extra?: string,
) {
  return h(
    "div",
    { class: "section-head" },
    h(
      "div",
      null,
      h("h2", null, comp.name),
      h(
        "div",
        { class: "meta" },
        [formatDateRange(comp.startDate, comp.endDate), comp.place, count != null ? plural(count, "Austrian") : null, extra]
          .filter(Boolean)
          .join(" · "),
      ),
    ),
    h(
      "div",
      { class: "links" },
      comp.live ? h("a", { href: comp.live.url, target: "_blank", rel: "noopener" }, `${comp.live.label} ↗`) : null,
      h("a", { href: `${WCA_SITE}/competitions/${comp.id}`, target: "_blank", rel: "noopener" }, "WCA ↗"),
    ),
  );
}

export function personLink(key: string, name: string): HTMLElement {
  return h("a", { href: `#/person/${encodeURIComponent(key)}`, class: "person" }, name);
}

export function recordTag(tag: RecordTag | null): HTMLElement | null {
  if (!tag) return null;
  return h("span", { class: `tag tag-${tag}`, title: RECORD_TITLE[tag] }, RECORD_LABEL[tag]);
}

function resultValue(value: number, eventId: string, kind: "single" | "average", tag: RecordTag | null, strong: boolean) {
  const text = formatResult(value, eventId, kind);
  return h("td", { class: "num value" }, strong ? h("strong", null, text) : text, recordTag(tag));
}

/** One competitor's results, one row per round, laid out like a WCA Live round table. */
export function resultsTable(rows: ResultRow[], roundUrl?: (roundId: string) => string): HTMLElement {
  const attempts = Math.max(...rows.map((r) => r.numberOfAttempts), 1);
  const head = h(
    "tr",
    null,
    h("th", null, "Round"),
    h("th", { class: "rank" }, "#"),
    Array.from({ length: attempts }, (_, i) => h("th", { class: "num" }, String(i + 1))),
    h("th", { class: "num" }, "Average"),
    h("th", { class: "num" }, "Best"),
  );
  const body = rows.map((row) => {
    const r = row.result;
    const roundLabel = roundUrl
      ? h("a", { href: roundUrl(row.roundId), target: "_blank", rel: "noopener" }, row.roundName)
      : row.roundName;
    const rankClass = r.advancing ? (r.advancingQuestionable ? "rank is-questionable" : "rank is-advancing") : "rank";
    return h(
      "tr",
      null,
      h("td", { class: "round" }, eventIcon(row.eventId, false), h("span", null, eventName(row.eventId)), h("span", { class: "round-name" }, roundLabel)),
      h(
        "td",
        { class: rankClass, title: r.advancing ? (r.advancingQuestionable ? "May advance" : "Advancing") : null },
        r.ranking ?? "",
      ),
      Array.from({ length: attempts }, (_, i) => {
        const attempt = r.attempts[i];
        return h("td", { class: "num" }, i < row.numberOfAttempts && attempt ? formatResult(attempt.result, row.eventId) : "");
      }),
      row.numberOfAttempts >= 3
        ? resultValue(r.average, row.eventId, "average", r.averageRecordTag, row.sortBy === "average")
        : h("td", { class: "num" }),
      resultValue(r.best, row.eventId, "single", r.singleRecordTag, row.sortBy === "best"),
    );
  });
  return h("div", { class: "table-scroll" }, h("table", { class: "results" }, h("thead", null, head), h("tbody", null, body)));
}

const STATUS_TITLE: Record<PendingStatus, string> = {
  registered: "Registered",
  qualified: "Qualified",
  provisional: "In an advancing spot; the previous round is still running",
};

const TIMING_CLASS: Record<RoundTiming, string> = { now: " is-open", late: " is-late", ahead: "" };

/** Rounds a competitor still has to compete in, as a row of chips. */
export function pendingList(pending: PendingRound[], timezone: string | undefined, multiDay: boolean, now = Date.now()): HTMLElement {
  return h(
    "ul",
    { class: "pending" },
    pending.map((p) => {
      const timing = roundTiming(p, now);
      const time = p.startTime ? formatTime(p.startTime, timezone, multiDay) : null;
      const title = [
        STATUS_TITLE[p.status],
        timing === "now" ? "round open now" : "",
        timing === "late" ? `scheduled ${time}, no result yet` : "",
      ];
      return h(
        "li",
        { class: `chip is-${p.status}${TIMING_CLASS[timing]}`, title: title.filter(Boolean).join("; ") },
        eventIcon(p.eventId, false),
        h("span", { class: "chip-event" }, eventName(p.eventId)),
        p.roundName ? h("span", { class: "chip-round" }, p.roundName) : null,
        timing === "now" ? h("span", { class: "chip-now" }, "now") : null,
        time ? h("span", { class: "chip-time" }, time) : null,
        p.group ? h("span", { class: "chip-group" }, `Group ${p.group}`) : null,
      );
    }),
  );
}

/** A competitor's block inside a competition: name, results table, rounds still to come. */
export function competitorBlock(comp: TodayCompetition, person: TodayCompetitor, showName = true): HTMLElement {
  const multiDay = comp.startDate !== comp.endDate;
  return h(
    "div",
    { class: "competitor" },
    showName
      ? h(
          "div",
          { class: "competitor-head" },
          h("h3", null, personLink(person.key, person.name)),
          h("span", { class: "muted" }, person.wcaId ?? "Newcomer"),
        )
      : null,
    person.results.length ? resultsTable(person.results, comp.live?.roundUrl) : null,
    person.pending.length
      ? h("div", { class: "pending-row" }, h("span", { class: "pending-label" }, comp.live ? "Still to compete" : "Registered"), pendingList(person.pending, comp.timezone, multiDay))
      : null,
    !person.results.length && !person.pending.length ? empty("No results or rounds yet.") : null,
  );
}

/** Event columns with a mark per registered event, as on the WCA registration list. */
export function registrationTable(
  eventIds: string[],
  rows: Registrant[],
): HTMLElement {
  return h(
    "div",
    { class: "table-scroll" },
    h(
      "table",
      { class: "registrations" },
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          h("th", null, "Name"),
          h("th", null, "WCA ID"),
          eventIds.map((e) => h("th", { class: "ev" }, eventIcon(e))),
          h("th", { class: "num" }, "Events"),
        ),
      ),
      h(
        "tbody",
        null,
        rows.map((r) => {
          const set = new Set(r.eventIds);
          return h(
            "tr",
            null,
            h("td", null, personLink(r.key, r.name)),
            h("td", { class: "muted" }, r.wcaId ?? "Newcomer"),
            eventIds.map((e) =>
              h("td", { class: "ev" }, set.has(e) ? h("span", { class: "mark", title: eventName(e) }, eventIcon(e, false)) : null),
            ),
            h("td", { class: "num" }, r.eventIds.length),
          );
        }),
      ),
    ),
  );
}
