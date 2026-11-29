#!/usr/bin/env node
// Builds public/data/upcoming.json: every Austrian registered for an ongoing or future WCA competition.
//
// Scans all ongoing and future competitions from the WCA API, then each competition's public
// registration list (accepted registrations only), and keeps the competitors whose country is AT.
// Usage: node scripts/build-data.ts [--country AT] [--out public/data/upcoming.json]
// Node runs this TypeScript directly (type stripping); `npm run build` type-checks it.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { registrantsFrom, type UpcomingFile, type UpcomingFileCompetition, type WcaRegistration } from "../src/upcomingFile.ts";

const API = "https://www.worldcubeassociation.org/api";
const { values: args } = parseArgs({
  options: {
    country: { type: "string", default: "AT" },
    out: { type: "string", default: "public/data/upcoming.json" },
  },
});
const COUNTRY = args.country.toUpperCase();
const OUT = args.out;
const CONCURRENCY = 3;

/** A competition as GET /api/v0/competitions lists it (fields used here). */
interface WcaCompetition {
  id: string;
  name: string;
  city: string;
  country_iso2: string;
  start_date: string;
  end_date: string;
  event_ids: string[];
  competitor_limit?: number | null;
  scoretaking_software?: UpcomingFileCompetition["scoretaking"];
  cancelled_at?: string | null;
}

/** Today's date in Vienna as YYYY-MM-DD. */
function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna" }).format(new Date());
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string, attempt = 1): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "wca-tools-competitor-viewer" } });
  if (res.ok) return res.json() as Promise<T>;
  if ((res.status === 429 || res.status >= 500) && attempt < 8) {
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : Math.min(30000, 1000 * 2 ** attempt));
    return getJson(url, attempt + 1);
  }
  throw new Error(`${res.status} ${url}`);
}

async function allCompetitions(from: string): Promise<WcaCompetition[]> {
  const comps: WcaCompetition[] = [];
  for (let page = 1; ; page++) {
    const batch = await getJson<WcaCompetition[]>(`${API}/v0/competitions?ongoing_and_future=${from}&sort=start_date&per_page=100&page=${page}`);
    comps.push(...batch);
    if (batch.length < 100) break;
  }
  // Pages can shift while paging; keep each competition once.
  const byId = new Map(comps.filter((c) => !c.cancelled_at).map((c) => [c.id, c]));
  return [...byId.values()];
}

/** Runs `fn` over `items` with at most `limit` at a time, reporting progress on stderr. */
async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
      done++;
      if (done % 50 === 0 || done === items.length) process.stderr.write(`  ${done}/${items.length}\n`);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return out;
}

async function main() {
  const from = today();
  process.stderr.write(`Competitions ongoing or after ${from}…\n`);
  const comps = await allCompetitions(from);
  process.stderr.write(`${comps.length} competitions, scanning registrations for ${COUNTRY}…\n`);

  let failed = 0;
  const results = await mapPool(comps, CONCURRENCY, async (c): Promise<UpcomingFileCompetition | null> => {
    let regs: WcaRegistration[];
    try {
      regs = await getJson<WcaRegistration[]>(`${API}/v1/competitions/${c.id}/registrations`);
    } catch (e) {
      failed++;
      process.stderr.write(`  skipped ${c.id}: ${e instanceof Error ? e.message : e}\n`);
      return null;
    }
    const competitors = registrantsFrom(regs, COUNTRY).sort((a, b) => a.name.localeCompare(b.name));
    if (competitors.length === 0) return null;
    return {
      id: c.id,
      name: c.name,
      city: c.city,
      countryIso2: c.country_iso2,
      startDate: c.start_date,
      endDate: c.end_date,
      eventIds: c.event_ids,
      competitorLimit: c.competitor_limit ?? null,
      scoretaking: c.scoretaking_software ?? null,
      competitors,
    };
  });

  const competitions = results.filter((c) => c !== null);
  const data: UpcomingFile = {
    generatedAt: new Date().toISOString(),
    country: COUNTRY,
    scanned: comps.length,
    failed,
    competitions,
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(data));
  const people = new Set(competitions.flatMap((c) => c.competitors.map((p) => p.userId)));
  process.stderr.write(`Wrote ${OUT}: ${competitions.length} competitions, ${people.size} competitors, ${failed} failed.\n`);
  if (failed > comps.length / 10) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
