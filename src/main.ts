import "@cubing/icons";
import "./style.css";
import { empty, notice } from "./components";
import { h } from "./h";
import { loadToday, type TodayData } from "./today";
import { futureCompetitions, loadUpcoming, type UpcomingData } from "./upcoming";
import { renderPerson } from "./views/person";
import { renderToday } from "./views/today";
import { renderUpcoming } from "./views/upcoming";

const REFRESH_MS = 60_000;
const main = document.getElementById("main")!;
const tabs = document.getElementById("tabs")!;
const status = document.getElementById("status")!;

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

function parseRoute(): { route: Route; anchor?: string } {
  const [path, anchor] = location.hash.replace(/^#/, "").split("#");
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "upcoming") return { route: { view: "upcoming" }, anchor };
  if (parts[0] === "person" && parts[1]) return { route: { view: "person", key: decodeURIComponent(parts[1]) }, anchor };
  return { route: { view: "today" }, anchor };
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
      { href: `#/${view}`, class: "tab", "aria-current": route.view === view ? "page" : null },
      label,
      count != null ? h("span", { class: "tab-count" }, count) : null,
    );
  tabs.replaceChildren(tab("today", "Today", todayCount), tab("upcoming", "Upcoming", upcomingCount));
}

function renderStatus(route: Route) {
  const parts: (Node | string)[] = [];
  if (route.view !== "upcoming" && today.data) parts.push(h("span", { class: "live-dot", "aria-hidden": "true" }), `Live · updated ${time(today.data.fetchedAt)}`);
  if (route.view === "upcoming" && upcoming.data) parts.push(`Registrations as of ${dateTime(upcoming.data.generatedAt)}`);
  status.replaceChildren(...parts);
}

/** A page backed by one resource: "Loading…" until its first load ends, then the error notice (if any) and the body. */
function page<T>(res: Resource<T>, body: (data: T | null) => Node[] | null): Node[] {
  if (!res.loaded) return [h("section", null, h("p", { class: "loading" }, "Loading…"))];
  const nodes = [...(res.error ? [notice(res.errorPrefix + res.error)] : []), ...(body(res.data) ?? [])];
  return nodes.length ? nodes : [h("section", null, empty("Nothing to show."))];
}

function pageFor(route: Route): Node[] {
  switch (route.view) {
    case "upcoming":
      return page(upcoming, (data) => data && renderUpcoming(data));
    case "today":
      return page(today, (data) => data && renderToday(data));
    case "person":
      return page(today, (data) => renderPerson(route.key, data, upcoming.data));
  }
}

function render() {
  const { route, anchor } = parseRoute();
  renderTabs(route);
  renderStatus(route);
  main.replaceChildren(...pageFor(route));
  if (anchor) document.getElementById(anchor)?.scrollIntoView();
}

async function refreshToday() {
  main.classList.add("is-loading");
  await load(today, () => loadToday(upcoming.data));
  main.classList.remove("is-loading");
}

async function start() {
  window.addEventListener("hashchange", () => {
    render();
    if (!parseRoute().anchor) window.scrollTo(0, 0);
  });
  render();
  await load(upcoming, loadUpcoming);
  render();
  await refreshToday();
  render();
  let refreshing = false;
  const tick = async () => {
    if (refreshing || document.hidden || parseRoute().route.view === "upcoming") return;
    refreshing = true;
    await refreshToday();
    refreshing = false;
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  };
  setInterval(tick, REFRESH_MS);
  // Back on a tab that sat in the background: refresh at once if the data is stale.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && today.data && Date.now() - today.data.fetchedAt.getTime() > REFRESH_MS) tick();
  });
}

start();
