import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type * as scriptModule from "./script.ts";
import type { TurnstileApi } from "./script.ts";

let loadTurnstile: typeof scriptModule.loadTurnstile;

const scripts = () => [...document.head.querySelectorAll<HTMLScriptElement>('script[src*="turnstile"]')];

beforeEach(async () => {
  vi.resetModules(); // The module remembers the script it loaded.
  ({ loadTurnstile } = await import("./script.ts"));
});

afterEach(() => {
  delete window.turnstile;

  for (const script of scripts()) {
    script.remove();
  }
});

const API: TurnstileApi = { render: () => null, remove: () => undefined };

describe("loadTurnstile", () => {
  test("resolves with the script's API, adding the script once", async () => {
    const firstLoad = loadTurnstile();
    const secondLoad = loadTurnstile();

    expect(scripts()).toHaveLength(1);

    window.turnstile = API;
    scripts()[0]!.dispatchEvent(new Event("load"));

    await expect(firstLoad).resolves.toBe(API);
    await expect(secondLoad).resolves.toBe(API);
  });

  test("resolves with `null` when the script is blocked, and adds it again for the next call", async () => {
    const load = loadTurnstile();

    scripts()[0]!.dispatchEvent(new Event("error"));

    await expect(load).resolves.toBeNull();
    expect(scripts()).toHaveLength(0);

    void loadTurnstile();

    expect(scripts()).toHaveLength(1);
  });

  test("resolves with `null` when the script neither loads nor fails in time", async () => {
    vi.useFakeTimers();

    const load = loadTurnstile();

    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();

    await expect(load).resolves.toBeNull();
  });

  test("a script that fails after its timeout does not end the next attempt", () => {
    vi.useFakeTimers();

    void loadTurnstile();

    const timedOutScript = scripts()[0]!;

    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();

    const nextLoad = loadTurnstile();

    timedOutScript.dispatchEvent(new Event("error"));

    expect(loadTurnstile()).toBe(nextLoad);
    expect(scripts()).toHaveLength(1);
  });
});
