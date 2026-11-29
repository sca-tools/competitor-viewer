import { afterEach, describe, expect, it, vi } from "vitest";
import { todayCompetition } from "../../src/model";
import { loadSiteLive, roundsToFetch, siteSnapshot, type SiteData, type SiteRound, type SiteRoundDetail, type Wcif } from "../../src/sources/wcaSite";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const round = (id: string, state: SiteRound["state"]): SiteRound => ({ id, format: "a", state });

/** Anna and Ben compete (AT); Carl is pending, Dora not competing, Eve from Croatia. */
const wcif: Wcif = {
  persons: [
    {
      name: "Anna", registrantId: 1, wcaUserId: 101, wcaId: "2016ANNA01", countryIso2: "AT",
      registration: { eventIds: ["333", "pyram"], status: "accepted" },
      assignments: [{ activityId: 12, assignmentCode: "competitor" }, { activityId: 21, assignmentCode: "staff-judge" }],
    },
    { name: "Ben", registrantId: 2, wcaUserId: 102, wcaId: null, countryIso2: "AT", registration: { eventIds: ["333"], status: "accepted" } },
    { name: "Carl", registrantId: 3, wcaUserId: 103, wcaId: "2015CARL01", countryIso2: "AT", registration: { eventIds: ["222"], status: "pending" } },
    {
      name: "Dora", registrantId: 4, wcaUserId: 104, wcaId: "2015DORA01", countryIso2: "AT",
      registration: { eventIds: ["222"], status: "accepted", isCompeting: false },
    },
    { name: "Eve", registrantId: 5, wcaUserId: 105, wcaId: "2015EVEE01", countryIso2: "HR", registration: { eventIds: ["333", "222", "pyram"], status: "accepted" } },
  ],
  events: [
    { id: "333", rounds: [{ id: "333-r1", results: [{ personId: 1 }, { personId: 5 }] }, { id: "333-r2" }, { id: "333-r3" }] },
    { id: "222", rounds: [{ id: "222-r1", results: [{ personId: 5 }] }] },
    { id: "pyram", rounds: [{ id: "pyram-r1", results: [{ personId: 5 }] }] },
  ],
  schedule: {
    venues: [
      {
        timezone: "Europe/Zagreb",
        rooms: [
          {
            activities: [
              {
                id: 10, activityCode: "333-r2", startTime: "2026-11-29T13:00:00Z",
                childActivities: [
                  { id: 11, activityCode: "333-r2-g1", startTime: "2026-11-29T13:00:00Z" },
                  { id: 12, activityCode: "333-r2-g2", startTime: "2026-11-29T13:20:00Z" },
                ],
              },
              { id: 20, activityCode: "pyram-r1", startTime: "2026-11-29T09:00:00Z", childActivities: [{ id: 21, activityCode: "pyram-r1-g1", startTime: "2026-11-29T09:00:00Z" }] },
            ],
          },
        ],
      },
    ],
  },
};

const data: SiteData = {
  competitionId: "TestOpen2026",
  rounds: [round("333-r1", "locked"), round("333-r2", "open"), round("333-r3", "pending"), round("222-r1", "locked"), round("pyram-r1", "locked")],
  wcif,
  registered: [],
};

const r1: SiteRoundDetail = {
  id: "333-r1",
  competitors: [{ id: 1, user_id: 101 }, { id: 5, user_id: 105 }],
  results: [
    {
      registration_id: 1, global_pos: 2, best: 800, average: 900, single_record_tag: "PR", average_record_tag: "XR",
      advancing: true, advancing_questionable: true,
      attempts: [5, 2, 4, 1, 3].map((n) => ({ attempt_number: n, value: 800 + n })),
    },
    {
      registration_id: 5, global_pos: 1, best: 700, average: 750, single_record_tag: null, average_record_tag: null,
      advancing: true, advancing_questionable: false, attempts: [],
    },
  ],
};

describe("roundsToFetch", () => {
  it("fetches open rounds of registered events and locked rounds the WCIF shows an Austrian in", () => {
    // 222 has no competing Austrian; pyram-r1 is locked with only Eve in it; 333-r3 is pending.
    expect(roundsToFetch(data).map((r) => r.id)).toEqual(["333-r1", "333-r2"]);
  });

  it("fetches every locked round of a registered event when there is no WCIF", () => {
    const registered = [{ key: "u102", userId: 102, wcaId: null, name: "Ben", eventIds: ["333", "pyram"] }];
    expect(roundsToFetch({ ...data, wcif: null, registered }).map((r) => r.id)).toEqual(["333-r1", "333-r2", "pyram-r1"]);
  });
});

describe("siteSnapshot", () => {
  const snapshot = siteSnapshot(data, new Map([["333-r1", r1]]))!; // 333-r2 failed to load

  it("takes the competitors from the WCIF and their results from the fetched rounds", () => {
    expect(snapshot.live.url).toBe("https://www.worldcubeassociation.org/competitions/TestOpen2026/live");
    expect(snapshot.timezone).toBe("Europe/Zagreb");
    expect(snapshot.entrants.map((e) => [e.key, e.results.length])).toEqual([["2016ANNA01", 1], ["u102", 0]]);
    expect(snapshot.events.find((e) => e.event.id === "333")!.rounds.map((r) => r.name)).toEqual(["First Round", "Second Round", "Final"]);
  });

  it("maps a result onto the WCA Live shape", () => {
    const [result] = snapshot.entrants[0].results;
    expect(result.attempts.map((a) => a.result)).toEqual([801, 802, 803, 804, 805]);
    expect(result.advancingQuestionable).toBe(false); // the round is locked
    expect([result.singleRecordTag, result.averageRecordTag]).toEqual(["PR", null]); // unknown tags are dropped
  });

  it("resolves group assignments, so the next round shows its group and time", () => {
    const anna = todayCompetition({ ...data, id: data.competitionId, name: "", startDate: "", endDate: "", place: "" }, snapshot, []).competitors[0];
    expect(anna.pending.map((p) => [p.eventId, p.roundName, p.status, p.open, p.group, p.startTime])).toEqual([
      ["333", "Second Round", "qualified", true, "2", "2026-11-29T13:20:00Z"],
    ]);
  });

  it("ranks averages and means by the average, best-of-n by the single", () => {
    const formats = siteSnapshot({ ...data, rounds: ["a", "m", "5", "3"].map((format, i) => ({ id: `333-r${i + 1}`, format, state: "open" as const })) }, new Map())!;
    expect(formats.events[0].rounds.map((r) => [r.format.numberOfAttempts, r.format.sortBy])).toEqual([
      [5, "average"], [3, "average"], [5, "best"], [3, "best"],
    ]);
  });

  it("is null without rounds or without Austrians", () => {
    expect(siteSnapshot({ ...data, rounds: [] }, new Map())).toBeNull();
    expect(siteSnapshot({ ...data, wcif: { ...wcif, persons: wcif.persons.slice(4) } }, new Map())).toBeNull();
  });
});

describe("loadSiteLive", () => {
  it("remembers a competition that does not publish live results on the WCA website", async () => {
    const fetchMock = vi.fn(async () => json({ error: "Scoretaking software needs to be set to Internal" }, 403));
    vi.stubGlobal("fetch", fetchMock);
    expect(await loadSiteLive("ExternalOpen2026", [])).toBeNull();
    expect(await loadSiteLive("ExternalOpen2026", [])).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refetches a round once after it locks, then keeps it cached", async () => {
    let state: SiteRound["state"] = "open";
    let attempts = 4;
    let detailCalls = 0;
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        vi.advanceTimersByTime(50); // network latency
        if (url.endsWith("/live/rounds")) return json({ rounds: [round("333-r1", state)] });
        if (url.endsWith("/live/rounds/333-r1")) {
          detailCalls++;
          return json({
            ...r1,
            results: [{ ...r1.results[0], attempts: Array.from({ length: attempts }, (_, i) => ({ attempt_number: i + 1, value: 700 })) }],
          });
        }
        return json({ error: "not found" }, 404); // no WCIF: registered competitors stand in
      }),
    );
    const registered = [{ key: "2016ANNA01", userId: 101, wcaId: "2016ANNA01", name: "Anna", eventIds: ["333"] }];
    const attemptsSeen = async () => (await loadSiteLive("RoundCacheOpen2026", registered))!.entrants[0].results[0].attempts.length;

    expect(await attemptsSeen()).toBe(4);
    state = "locked";
    attempts = 5; // the last attempt was entered just before the round locked
    expect(await attemptsSeen()).toBe(5);
    expect(await attemptsSeen()).toBe(5);
    expect(detailCalls).toBe(2);
  });
});
