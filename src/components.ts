/** Shared UI pieces: the stack of competitions, results tables in the WCA Live layout, tables with an event grid. */
import { byEventOrder, eventIconClass, eventName, shortEventName } from "./events";
import { formatDateRange, formatResult, formatTime } from "./format";
import { h, type Child } from "./h";
import { WCA_SITE } from "./http";
import type { CompetitionBase, LiveSource, Registrant, ResultRow, TodayCompetition, TodayCompetitor } from "./model";
import { roundTiming, type PendingRound, type PendingStatus, type RecordTag } from "./rounds";

/** What a view shows: the header's title and facts, and the page below the tabs. */
export interface Page {
  title: string;
  facts: Child[];
  body: Node[];
}

/** The continental record of Austrian competitors is the European record. */
const RECORD_LABEL: Record<RecordTag, string> = { WR: "WR", CR: "ER", NR: "NR", PR: "PR" };
const RECORD_TITLE: Record<RecordTag, string> = {
  WR: "World record",
  CR: "Continental record",
  NR: "National record",
  PR: "Personal record",
};

/** One header fact per record kind that was set, e.g. "1 NR", "5 PRs". */
export const recordFacts = (counts: Record<RecordTag, number>): string[] =>
  (["WR", "CR", "NR", "PR"] as const)
    .filter((tag) => counts[tag])
    .map((tag) => `${counts[tag]} ${RECORD_LABEL[tag]}${counts[tag] === 1 ? "" : "s"}`);

export const empty = (text: string) => h("p", { class: "muted" }, text);
export const loading = () => h("p", { class: "muted", role: "status" }, h("span", { class: "spinner", "aria-hidden": "true" }), "Loading…");
export const errorNotice = (text: string, retry?: () => void) =>
  h("p", { class: "error", role: "alert" }, text, retry ? h("button", { type: "button", class: "button", onclick: retry }, "Retry") : null);

const externalLink = (href: string, text: string) => h("a", { href, target: "_blank", rel: "noopener" }, text);

type Listed = CompetitionBase & { live?: LiveSource };

/** Date, place and an optional note, then links to the competition's live results and WCA page. */
export function competitionMeta(comp: Listed, note?: string): HTMLElement {
  const wcaPage = externalLink(`${WCA_SITE}/competitions/${comp.id}`, "WCA");
  wcaPage.setAttribute("aria-label", `${comp.name} on the WCA website`);
  return h(
    "p",
    { class: "meta" },
    [formatDateRange(comp.startDate, comp.endDate), comp.place, note].filter(Boolean).join(" · "),
    // En spaces: a wider gap that disappears where the line breaks.
    comp.live ? ["\u2002", externalLink(comp.live.url, comp.live.label)] : null,
    "\u2002",
    wcaPage,
  );
}

export interface StackItem {
  comp: Listed;
  count: number;
  note?: string;
  detail: HTMLElement;
}

/** The id of a competition's section, also used as the anchor in links to it. */
export const competitionAnchor = (id: string) => `c-${id}`;

/** All competitions one below the other: each with its heading beside its details. `linked` is the one a link led to. */
export function stack(items: StackItem[], linked: string | undefined, head?: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "stack" },
    head,
    items.map(({ comp, count, note, detail }) =>
      h(
        "section",
        { id: competitionAnchor(comp.id), class: comp.id === linked ? "comp is-linked" : "comp" },
        h(
          "div",
          { class: "comp-head" },
          h("h2", null, comp.name),
          competitionMeta(comp, note),
          h("span", { class: "num" }, count, h("span", { class: "visually-hidden" }, count === 1 ? " Austrian" : " Austrians")),
        ),
        detail,
      ),
    ),
  );
}

function personLink(key: string, name: string): HTMLElement {
  return h("a", { href: `#/person/${encodeURIComponent(key)}`, class: "person" }, name);
}

function eventIcon(eventId: string): HTMLElement {
  return h("span", { class: `cubing-icon ${eventIconClass(eventId)}`, role: "img", "aria-label": eventName(eventId), title: eventName(eventId) });
}

export const eventIcons = (eventIds: string[]): HTMLElement =>
  h("p", { class: "section-events" }, [...eventIds].sort(byEventOrder).map(eventIcon));

interface GridRow {
  cells: HTMLElement[];
  eventIds: string[];
}

/**
 * Rows ending in a grid of events: one column per event, with its icon where the row is registered for it. When the
 * events `held` are known, the ones a row is not registered for get a dot. Narrow tables show the grid below the row's
 * other cells, so its elements carry explicit roles like the results table's.
 */
function eventGrid(className: string, columns: string[], labels: string[], rows: GridRow[], held?: string[]): HTMLElement {
  const events = [...new Set(columns)].sort(byEventOrder);
  const eventCell = (row: GridRow, e: string) => {
    if (row.eventIds.includes(e)) return cell("ev", eventIcon(e));
    return cell(!held ? "ev" : held.includes(e) ? "ev is-held" : "ev is-absent");
  };
  const table = h(
    "table",
    { class: `rows ${className}`, role: "table", style: `--events: ${events.length}; --held: ${held?.length ?? events.length}` },
    h(
      "thead",
      { role: "rowgroup" },
      h(
        "tr",
        { role: "row" },
        labels.map((label) => h("th", { scope: "col", role: "columnheader" }, h("span", { class: "visually-hidden" }, label))),
        events.map((e) => h("th", { class: "ev", scope: "col", role: "columnheader" }, eventIcon(e))),
      ),
    ),
    h(
      "tbody",
      { role: "rowgroup" },
      rows.map((row) => h("tr", { role: "row" }, row.cells, events.map((e) => eventCell(row, e)))),
    ),
  );
  return h("div", { class: "table-box" }, table);
}

/** One row of event icons for a whole stack whose people tables share the same `columns`. */
export function eventHead(columns: string[]): HTMLElement {
  const events = [...new Set(columns)].sort(byEventOrder);
  return h(
    "div",
    { class: "stack-head", "aria-hidden": "true" },
    h("div", { class: "table-box" }, h("div", { class: "event-head", style: `--events: ${events.length}` }, events.map(eventIcon))),
  );
}

/** Registered people with their WCA ID and events. In a stack, `shared` has the stack's columns and the events held. */
export function peopleTable(people: Registrant[], shared?: { columns: string[]; held: string[] }): HTMLElement {
  return eventGrid(
    shared ? "people is-shared" : "people",
    shared?.columns ?? people.flatMap((p) => p.eventIds),
    ["Name", "WCA ID"],
    people.map((p) => ({
      cells: [cell("name", personLink(p.key, p.name)), cell("wca-id", p.wcaId ?? "Newcomer")],
      eventIds: p.eventIds,
    })),
    shared?.held,
  );
}

/** One person's competitions with their registered events; each links to its place on the Upcoming tab. */
export function competitionTable(rows: { comp: CompetitionBase; eventIds: string[] }[]): HTMLElement {
  return eventGrid(
    "comps",
    rows.flatMap((row) => row.eventIds),
    ["Competition", "Date", "Place"],
    rows.map(({ comp, eventIds }) => ({
      cells: [
        cell("name", h("a", { href: `#/upcoming#${competitionAnchor(comp.id)}`, class: "person" }, comp.name)),
        cell("dates", formatDateRange(comp.startDate, comp.endDate)),
        cell("place", comp.place),
      ],
      eventIds,
    })),
  );
}

function recordTag(tag: RecordTag | null): HTMLElement | null {
  if (!tag) return null;
  return h("span", { class: `tag tag-${tag}`, title: RECORD_TITLE[tag] }, RECORD_LABEL[tag]);
}

/** The table's elements carry explicit roles because narrow screens lay the rows out as flex boxes. */
const cell = (className: string, ...children: Child[]) => h("td", { class: className, role: "cell" }, ...children);

function roundCell(eventId: string, round: Child): HTMLElement {
  return cell("round", h("span", { class: "event", title: eventName(eventId) }, shortEventName(eventId)), " ", round ? h("small", null, round) : null);
}

function valueCell(value: number, eventId: string, kind: "single" | "average", tag: RecordTag | null, strong: boolean) {
  const text = formatResult(value, eventId, kind);
  return cell("value", recordTag(tag), strong ? h("strong", null, text) : text);
}

function rankCell({ ranking, advancing, advancingQuestionable }: ResultRow["result"]): HTMLElement {
  const [className, title] = !advancing
    ? ["rank", null]
    : advancingQuestionable
      ? ["rank is-questionable", "May advance"]
      : ["rank is-advancing", "Advancing"];
  return h("td", { class: className, role: "cell", title }, ranking ?? "", title ? h("span", { class: "visually-hidden" }, ` ${title}`) : null);
}

function resultRow(row: ResultRow, attempts: number, live: LiveSource | undefined): HTMLElement {
  const r = row.result;
  return h(
    "tr",
    { class: "result", role: "row" },
    roundCell(row.eventId, live ? externalLink(live.roundUrl(row.roundId), row.roundName) : row.roundName),
    rankCell(r),
    Array.from({ length: attempts }, (_, i) => {
      const attempt = i < row.numberOfAttempts ? r.attempts[i] : undefined;
      return cell("attempt", attempt ? formatResult(attempt.result, row.eventId) : null);
    }),
    row.numberOfAttempts >= 3
      ? valueCell(r.average, row.eventId, "average", r.averageRecordTag, row.sortBy === "average")
      : cell("value"),
    valueCell(r.best, row.eventId, "single", r.singleRecordTag, row.sortBy === "best"),
  );
}

const STATUS_TITLE: Record<PendingStatus, string> = {
  registered: "Registered",
  qualified: "Qualified",
  provisional: "In an advancing spot; the previous round is still running",
};

/** A round the competitor still has to compete in: when, in which group, and whether it is open now. */
function pendingRow(p: PendingRound, colspan: number, timezone: string | undefined, multiDay: boolean, now: number): HTMLElement {
  const timing = roundTiming(p, now);
  const time = p.startTime ? formatTime(p.startTime, timezone, multiDay) : null;
  const title = timing === "late" ? `Scheduled ${time}, no result yet` : STATUS_TITLE[p.status];
  const details = [
    timing === "now" ? h("span", { class: "now" }, "Now") : null,
    time ? h("span", { class: "start" }, time) : null,
    p.group ? h("span", null, `Group ${p.group}`) : null,
    p.status === "provisional" ? h("span", { class: "muted" }, "provisional") : null,
  ].filter((d) => d != null);
  return h(
    "tr",
    { role: "row" },
    roundCell(p.eventId, p.roundName),
    h(
      "td",
      { class: `next is-${timing}`, role: "cell", colspan, title },
      details.length ? details : h("span", { class: "muted" }, "to come"),
    ),
  );
}

/**
 * Results of a competition's competitors, laid out like a WCA Live round table: one row per round, then the rounds
 * still to come. `showNames` puts each competitor's name above their rows.
 */
export function resultsTable(comp: TodayCompetition, people: TodayCompetitor[], showNames = true): HTMLElement {
  const multiDay = comp.startDate !== comp.endDate;
  const now = Date.now();
  const results = people.flatMap((p) => p.results);
  const attempts = Math.max(0, ...results.map((r) => r.numberOfAttempts));
  // Round, rank, attempts, average and best; only the round and its time while there are no results.
  const columns = results.length ? attempts + 4 : 2;

  const column = (className: string, label: Child) => h("th", { class: className, scope: "col", role: "columnheader" }, label);
  const head = h(
    "thead",
    { role: "rowgroup" },
    h(
      "tr",
      { role: "row" },
      column("round", "Round"),
      column("rank", "#"),
      Array.from({ length: attempts }, (_, i) => column("attempt", i + 1)),
      column("value", "Average"),
      column("value", "Best"),
    ),
  );
  const group = (p: TodayCompetitor) =>
    h(
      "tbody",
      { role: "rowgroup" },
      h(
        "tr",
        { role: "row", hidden: !showNames },
        h(
          "th",
          { class: "competitor", colspan: columns, scope: "rowgroup", role: "rowheader" },
          h("h3", null, personLink(p.key, p.name)),
          h("span", { class: "muted" }, p.wcaId ?? "Newcomer"),
        ),
      ),
      p.results.map((row) => resultRow(row, attempts, comp.live)),
      p.pending.map((round) => pendingRow(round, columns - 1, comp.timezone, multiDay, now)),
      !p.results.length && !p.pending.length
        ? h("tr", { role: "row" }, h("td", { class: "none", role: "cell", colspan: columns }, "No results or rounds yet."))
        : null,
    );
  return h("div", { class: "table-box" }, h("table", { class: "results", role: "table" }, results.length ? head : null, people.map(group)));
}

/** A competition's competitors today: their results, or their registered events when it has no live results. */
export function todayDetail(comp: TodayCompetition): HTMLElement {
  if (comp.live) return resultsTable(comp, comp.competitors);
  return peopleTable(comp.competitors.map((p) => ({ ...p, eventIds: p.pending.map((round) => round.eventId) })));
}
