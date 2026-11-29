import { describe, expect, it } from "vitest";
import { registrantsFrom } from "../src/upcomingFile";

describe("registrantsFrom", () => {
  it("keeps the competitors from one country with their registered events", () => {
    const regs = [
      { user_id: 1, user: { wca_id: "2016STAB01", name: "Anna", country_iso2: "AT" }, competing: { event_ids: ["333", "222"] } },
      { user_id: 2, user: { wca_id: null, name: "Ben", country_iso2: "AT" } },
      { user_id: 3, user: { wca_id: "2015EVEE01", name: "Eve", country_iso2: "HR" }, competing: { event_ids: ["333"] } },
      { user_id: 4 },
    ];
    expect(registrantsFrom(regs, "AT")).toEqual([
      { userId: 1, wcaId: "2016STAB01", name: "Anna", eventIds: ["333", "222"] },
      { userId: 2, wcaId: null, name: "Ben", eventIds: [] },
    ]);
  });
});
