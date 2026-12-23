import { beforeEach, describe, expect, test, vi } from "vitest";

import { DailyCounter, countingRequest } from "./daily-counter.ts";

import type { DurableObjectState } from "cloudflare:workers";

const storedValues = new Map<string, unknown>();

beforeEach(() => {
  storedValues.clear();
  vi.useFakeTimers({ now: new Date("2026-01-01T12:00:00Z") });

  return () => vi.useRealTimers();
});

const LIMIT = 2;

const state: DurableObjectState = {
  storage: {
    get: <T>(key: string) => Promise.resolve(storedValues.get(key) as T | undefined),
    put: (key, value) => {
      storedValues.set(key, value);
      return Promise.resolve();
    },
  },
};

const statusOfNextUse = async () => (await new DailyCounter(state).fetch(countingRequest(LIMIT))).status;

describe("DailyCounter", () => {
  // Each use reads the count from storage through a new instance, as the runtime evicts an idle Durable Object.
  test("accepts uses up to the limit, and refuses the next one", async () => {
    await expect(statusOfNextUse()).resolves.toBe(204);
    await expect(statusOfNextUse()).resolves.toBe(204);
    await expect(statusOfNextUse()).resolves.toBe(429);
  });

  test("counts from zero again when the UTC date changes", async () => {
    await statusOfNextUse();
    await statusOfNextUse();

    vi.setSystemTime(new Date("2026-01-01T23:59:59Z"));

    await expect(statusOfNextUse()).resolves.toBe(429);

    vi.setSystemTime(new Date("2026-01-02T00:00:00Z"));

    await expect(statusOfNextUse()).resolves.toBe(204);
  });
});
