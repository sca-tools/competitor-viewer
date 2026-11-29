import { describe, expect, it } from "vitest";
import { pendingRounds, roundTiming, type LiveCompetitionEvent, type LiveResult, type PendingRound } from "../src/rounds";

const round = (id: string, number: number, name: string, open = false, finished = false) => ({
  id, number, name, open, finished, format: { numberOfAttempts: 5, sortBy: "average" as const },
});
const events: LiveCompetitionEvent[] = [
  { event: { id: "333" }, rounds: [round("a1", 1, "First Round"), round("a2", 2, "Final")] },
  { event: { id: "222" }, rounds: [round("b1", 1, "First Round", true, true), round("b2", 2, "Final")] },
  { event: { id: "pyram" }, rounds: [round("c1", 1, "First Round", true, false), round("c2", 2, "Final")] },
];
const result = (roundId: string, advancing: boolean, attempts = 5): LiveResult => ({
  ranking: 1, best: 500, average: 600, singleRecordTag: null, averageRecordTag: null,
  advancing, advancingQuestionable: false, attempts: Array.from({ length: attempts }, () => ({ result: 600 })), round: { id: roundId },
});

describe("pendingRounds", () => {
  it("lists the first round of registered events not yet started", () => {
    const p = pendingRounds(events, [], ["333"], [], []);
    expect(p.map((x) => [x.eventId, x.roundName, x.status])).toEqual([["333", "First Round", "registered"]]);
  });
  it("lists the next round after qualifying from a finished round", () => {
    const p = pendingRounds(events, [result("b1", true)], [], [], []);
    expect(p.map((x) => [x.eventId, x.roundName, x.status])).toEqual([["222", "Final", "qualified"]]);
  });
  it("drops an event after elimination", () => {
    expect(pendingRounds(events, [result("b1", false)], ["222"], [], [])).toEqual([]);
  });
  it("marks the next round provisional while the current round runs", () => {
    const p = pendingRounds(events, [result("c1", true)], [], [], []);
    expect(p.map((x) => [x.eventId, x.status])).toEqual([["pyram", "provisional"]]);
  });
  it("marks a round as open and skips a finished round the competitor missed", () => {
    const p = pendingRounds(events, [], ["pyram", "222"], [], []);
    expect(p.map((x) => [x.eventId, x.open])).toEqual([["pyram", true]]);
  });
  it("takes time and group from the competitor's assignment, else the schedule, and sorts by time", () => {
    const p = pendingRounds(
      events,
      [],
      ["333", "pyram"],
      [{ assignmentCode: "competitor", activity: { activityCode: "333-r1-g3", startTime: "2026-11-22T09:27:30Z" } }],
      [{ activityCode: "pyram-r1", startTime: "2026-11-22T08:00:00Z" }],
    );
    expect(p.map((x) => [x.eventId, x.startTime, x.group])).toEqual([
      ["pyram", "2026-11-22T08:00:00Z", undefined],
      ["333", "2026-11-22T09:27:30Z", "3"],
    ]);
  });
  it("ignores events where the competitor only has staff assignments", () => {
    const staff = [{ assignmentCode: "staff-judge", activity: { activityCode: "333-r1-g2", startTime: "2026-11-22T08:00:00Z" } }];
    expect(pendingRounds(events, [], [], staff, [])).toEqual([]);
  });
});

describe("roundTiming", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");
  const at = (time: string | undefined, open: boolean): PendingRound => ({ eventId: "333", status: "registered", open, startTime: time });
  it("is now for an open round that has started, starts within 30 minutes or has no time", () => {
    expect(roundTiming(at("2026-11-29T11:00:00Z", true), now)).toBe("now");
    expect(roundTiming(at("2026-11-29T12:20:00Z", true), now)).toBe("now");
    expect(roundTiming(at(undefined, true), now)).toBe("now");
  });
  it("is ahead for a closed round or an open one starting later", () => {
    expect(roundTiming(at("2026-11-29T11:00:00Z", false), now)).toBe("ahead");
    expect(roundTiming(at("2026-11-29T12:40:00Z", true), now)).toBe("ahead");
    expect(roundTiming(at(undefined, false), now)).toBe("ahead");
  });
  it("is late more than 2 hours after the start without a result, even while open", () => {
    expect(roundTiming(at("2026-11-29T10:00:00Z", true), now)).toBe("now"); // exactly 2 hours: not late yet
    expect(roundTiming(at("2026-11-29T09:59:00Z", true), now)).toBe("late");
    expect(roundTiming(at("2026-11-29T09:00:00Z", false), now)).toBe("late");
  });
});
