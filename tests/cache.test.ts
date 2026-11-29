import { afterEach, describe, expect, it, vi } from "vitest";
import { cached, CACHE_TTL } from "../src/cache";

afterEach(() => vi.useRealTimers());

describe("cached", () => {
  it("reuses a value until it expires", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async (k: string) => `${k}${load.mock.calls.length}`);
    const get = cached(load);
    expect(await get("a")).toBe("a1");
    expect(await get("a")).toBe("a1");
    vi.advanceTimersByTime(CACHE_TTL + 1);
    expect(await get("a")).toBe("a2");
  });

  it("loads again when the cached value is not newer than asked for", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => {
      vi.advanceTimersByTime(50); // network latency
      return load.mock.calls.length;
    });
    const get = cached(load);
    await get("a");
    const seenFinished = Date.now();
    expect(await get("a", { newerThan: seenFinished })).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(await get("a", { newerThan: seenFinished })).toBe(2);
  });

  it("serves the last value when loading fails, and throws when there is none", async () => {
    let fail = false;
    const get = cached(async (k: string) => {
      if (fail) throw new Error("down");
      return k;
    });
    await get("a");
    fail = true;
    expect(await get("a", { newerThan: Date.now() })).toBe("a");
    await expect(get("b")).rejects.toThrow("down");
  });
});
