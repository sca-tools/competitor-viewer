import { describe, expect, it } from "vitest";
import { personKey, roundName, todayCompetition, wcaIdOfKey, type LiveSnapshot } from "../src/model";

describe("roundName", () => {
  it("names rounds like the WCA", () => {
    expect([1].map((n) => roundName(n, 1))).toEqual(["Final"]);
    expect([1, 2, 3].map((n) => roundName(n, 3))).toEqual(["First Round", "Second Round", "Final"]);
    expect([1, 2, 3, 4].map((n) => roundName(n, 4))).toEqual(["First Round", "Second Round", "Semi Final", "Final"]);
  });
});

describe("person keys", () => {
  it("round-trip WCA IDs and mark newcomers", () => {
    expect(wcaIdOfKey(personKey("2016STAB01", 7))).toBe("2016STAB01");
    expect(personKey(null, 7)).toBe("u7");
    expect(wcaIdOfKey("u7")).toBeNull();
  });
});

describe("todayCompetition", () => {
  const base = { id: "TestOpen2026", name: "Test Open 2026", startDate: "2026-11-28", endDate: "2026-11-29", place: "Graz, Austria" };
  const registered = [
    { key: "u2", name: "Zoe", wcaId: null, eventIds: ["pyram", "333"] },
    { key: "2016STAB01", name: "Anna", wcaId: "2016STAB01", eventIds: ["222"] },
  ];

  it("lists registered events, sorted by name and event order, when there is no live data", () => {
    const comp = todayCompetition(base, null, registered);
    expect(comp.live).toBeUndefined();
    expect(comp.competitors.map((c) => [c.name, c.pending.map((p) => [p.eventId, p.status])])).toEqual([
      ["Anna", [["222", "registered"]]],
      ["Zoe", [["333", "registered"], ["pyram", "registered"]]],
    ]);
  });

  it("builds results and rounds to come from a snapshot", () => {
    const snapshot: LiveSnapshot = {
      live: { label: "WCA Live", url: "https://example.org", roundUrl: (id) => id },
      timezone: "Europe/Vienna",
      events: [
        {
          event: { id: "333" },
          rounds: [
            { id: "r1", number: 1, name: "First Round", open: false, finished: true, format: { numberOfAttempts: 5, sortBy: "average" } },
            { id: "r2", number: 2, name: "Final", open: false, finished: false, format: { numberOfAttempts: 5, sortBy: "average" } },
          ],
        },
      ],
      schedule: [],
      entrants: [
        {
          ...registered[1],
          eventIds: ["333"],
          assignments: [],
          results: [
            {
              ranking: 3, best: 900, average: 1000, singleRecordTag: "PR", averageRecordTag: null,
              advancing: true, advancingQuestionable: false, attempts: Array.from({ length: 5 }, () => ({ result: 1000 })), round: { id: "r1" },
            },
          ],
        },
      ],
    };
    const comp = todayCompetition(base, snapshot, registered);
    expect(comp.live?.label).toBe("WCA Live");
    expect(comp.timezone).toBe("Europe/Vienna");
    expect(comp.competitors).toHaveLength(1);
    const [anna] = comp.competitors;
    expect(anna.results.map((r) => [r.eventId, r.roundName, r.numberOfAttempts, r.sortBy])).toEqual([["333", "First Round", 5, "average"]]);
    expect(anna.pending.map((p) => [p.eventId, p.roundName, p.status])).toEqual([["333", "Final", "qualified"]]);
  });
});
