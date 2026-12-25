import "@cubing/icons";
import "./style.css";
import { competitionAnchor, empty, errorNotice, loading, type Page } from "./components";
import { h, type Child } from "./h";
import { loadToday, type TodayData } from "./today";
import { futureCompetitions, loadUpcoming, type UpcomingData } from "./upcoming";
import { renderPerson } from "./views/person";
import { renderToday } from "./views/today";
import { renderUpcoming } from "./views/upcoming";

const SITE = "Austrian Cubers";
const REFRESH_MS = 60_000;
const main = document.getElementById("main")!;
const tabs = document.getElementById("tabs")!;
const title = document.getElementById("title")!;
const facts = document.getElementById("facts")!;
const home = document.getElementById("home")!;

type Route = { view: "today" } | { view: "upcoming" } | { view: "person"; key: string };

/** Data loaded in the background. A failed reload keeps the last data and sets `error`. */
interface Resource<T> {
  data: T | null;
  error: string | null;
  /** A load has finished, successfully or not. */
  loaded: boolean;
  /** Put before `error` in the notice. */
  errorPrefix: string;
}

const resource = <T>(errorPrefix = ""): Resource<T> => ({ data: null, error: null, loaded: false, errorPrefix });

async function load<T>(res: Resource<T>, loader: () => Promise<T>): Promise<void> {
  try {
    res.data = await loader();
    res.error = null;
  } catch (e) {
    res.error = e instanceof Error ? e.message : String(e);
  }
  res.loaded = true;
}

const today = resource<TodayData>("Live results could not be loaded: ");
const upcoming = resource<UpcomingData>();

/** `#/view`, `#/view#c-CompetitionId` or `#/person/key`. */
function parseRoute(): { route: Route; competition?: string } {
  const [path, anchor] = location.hash.replace(/^#/, "").split("#");
  const parts = path.split("/").filter(Boolean);
  const competition = anchor?.startsWith("c-") ? decodeURIComponent(anchor.slice(2)) : undefined;
  if (parts[0] === "upcoming") return { route: { view: "upcoming" }, competition };
  if (parts[0] === "person" && parts[1]) return { route: { view: "person", key: decodeURIComponent(parts[1]) } };
  return { route: { view: "today" }, competition };
}

const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function renderTabs(route: Route) {
  const todayCount = today.data?.competitions.length;
  const upcomingCount = upcoming.data ? futureCompetitions(upcoming.data).length : undefined;
  const tab = (view: "today" | "upcoming", label: string, count?: number) =>
    h(
      "a",
      { href: `#/${view}`, id: `tab-${view}`, class: `tab tab-${view}`, "aria-current": route.view === view ? "page" : null },
      label,
      count != null
        ? h("span", null, count, h("span", { class: "visually-hidden" }, count === 1 ? " competition" : " competitions"))
        : null,
    );
  tabs.replaceChildren(tab("today", "Today", todayCount), tab("upcoming", "Upcoming", upcomingCount));
}

let refreshing = false;

const updated = () =>
  today.data && [`Updated ${time(today.data.fetchedAt)}`, refreshing ? h("span", { class: "spinner", "aria-hidden": "true" }) : null];

/** A page backed by one resource: "Loading…" until its first load ends, then the error notice (if any) and the page. */
function page<T>(res: Resource<T>, content: (data: T | null) => Omit<Page, "title"> | null, retry?: () => void): Omit<Page, "title"> {
  if (!res.loaded) return { facts: [], body: [loading()] };
  const error = res.error ? [errorNotice(res.errorPrefix + res.error, retry)] : [];
  const { facts, body } = content(res.data) ?? { facts: [], body: [] };
  const nodes = [...error, ...body];
  return { facts, body: nodes.length ? nodes : [empty("Nothing to show.")] };
}

function pageFor(route: Route, linked?: string): Page {
  switch (route.view) {
    case "upcoming":
      return {
        title: SITE,
        ...page(upcoming, (data) => {
          if (!data) return null;
          const { facts, body } = renderUpcoming(data, linked);
          return { facts: [...facts, `Registrations as of ${dateTime(data.generatedAt)}`], body };
        }),
      };
    case "today":
      return {
        title: SITE,
        ...page(
          today,
          (data) => {
            if (!data) return null;
            const { facts, body } = renderToday(data, linked);
            return { facts: [...facts, updated()], body };
          },
          refreshToday,
        ),
      };
    case "person": {
      const person = renderPerson(route.key, today.data, upcoming.data);
      const { facts, body } = page(today, () => ({ facts: [...person.facts, updated()], body: person.body }), refreshToday);
      return { title: person.title, facts: today.loaded ? facts : person.facts.slice(0, 1), body };
    }
  }
}

const fact = (child: Child) => child && h("span", null, child);

/** Set by a navigation to a competition, until that competition has been scrolled to. */
let scrollTarget: string | null = null;

function render() {
  const { route, competition } = parseRoute();
  const focused = document.activeElement?.id;
  const { title: heading, facts: items, body } = pageFor(route, competition);
  renderTabs(route);
  title.textContent = heading;
  document.title = heading === SITE ? SITE : `${heading} · ${SITE}`;
  facts.replaceChildren(...items.map(fact).filter((node) => node instanceof Node));
  home.hidden = route.view !== "person";
  main.className = `panel ${route.view === "person" ? "profile" : route.view}`;
  main.replaceChildren(...body);
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true });

  const target = scrollTarget && competitionAnchor(scrollTarget);
  if (target && document.getElementById(target)) {
    scrollTarget = null;
    const scroll = () => document.getElementById(target)?.scrollIntoView();
    scroll();
    // On a first visit the font arrives after this and changes the heights above.
    document.fonts.ready.then(scroll);
  }
}

function navigate() {
  scrollTarget = parseRoute().competition ?? null;
  render();
}

async function refreshToday() {
  if (refreshing) return;
  refreshing = true;
  render();
  await load(today, () => loadToday(upcoming.data));
  refreshing = false;
  render();
}

async function start() {
  window.addEventListener("hashchange", () => {
    window.scrollTo(0, 0);
    navigate();
  });
  navigate();
  await load(upcoming, loadUpcoming);
  render();
  await refreshToday();
  const tick = () => {
    if (!document.hidden && parseRoute().route.view !== "upcoming") refreshToday();
  };
  setInterval(tick, REFRESH_MS);
  // Back on a tab that sat in the background: refresh at once if the data is stale.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && today.data && Date.now() - today.data.fetchedAt.getTime() > REFRESH_MS) tick();
  });
}

start();
