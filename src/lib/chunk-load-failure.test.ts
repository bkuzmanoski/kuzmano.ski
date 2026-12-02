import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  CHUNK_LOAD_RELOAD_STORAGE_KEY,
  MIN_RELOAD_INTERVAL_MS,
  reloadOnChunkLoadFailure,
} from "./chunk-load-failure.ts";

const NOW_MS = new Date("2026-01-01T00:00:00Z").getTime();

const reload = vi.fn();

let stopListening: () => void;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW_MS });
  reload.mockReset();
  stopListening = reloadOnChunkLoadFailure(reload);
});

afterEach(() => {
  stopListening();
  vi.useRealTimers();
});

function dispatchPreloadError(): Event {
  const event = new Event("vite:preloadError", { cancelable: true });

  window.dispatchEvent(event);

  return event;
}

const storedReloadAt = () => sessionStorage.getItem(CHUNK_LOAD_RELOAD_STORAGE_KEY);

describe("reloadOnChunkLoadFailure", () => {
  test("reloads the page on a `vite:preloadError` event and records the time of the reload", () => {
    dispatchPreloadError();

    expect(reload).toHaveBeenCalledOnce();
    expect(storedReloadAt()).toBe(String(NOW_MS));
  });

  test("does not cancel the `vite:preloadError` event", () => {
    // Vite resolves the import to `undefined` for a canceled event, so the caller would receive `undefined` instead of
    // the rejection.
    expect(dispatchPreloadError().defaultPrevented).toBe(false);
  });

  test("does not reload the page or record a reload while the browser is offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    dispatchPreloadError();

    expect(reload).not.toHaveBeenCalled();
    expect(storedReloadAt()).toBeNull();
  });

  test("does not reload the page or record a reload within `MIN_RELOAD_INTERVAL_MS` of the previous reload", () => {
    const previousReloadAt = String(NOW_MS - (MIN_RELOAD_INTERVAL_MS - 1));

    sessionStorage.setItem(CHUNK_LOAD_RELOAD_STORAGE_KEY, previousReloadAt);
    dispatchPreloadError();

    expect(reload).not.toHaveBeenCalled();
    expect(storedReloadAt()).toBe(previousReloadAt);
  });

  test("reloads the page and records the time of the reload `MIN_RELOAD_INTERVAL_MS` after the previous reload", () => {
    sessionStorage.setItem(CHUNK_LOAD_RELOAD_STORAGE_KEY, String(NOW_MS - MIN_RELOAD_INTERVAL_MS));
    dispatchPreloadError();

    expect(reload).toHaveBeenCalledOnce();
    expect(storedReloadAt()).toBe(String(NOW_MS));
  });

  test("reloads the page once when the previous reload is later than the current time", () => {
    // The system clock stepped back after the previous reload.
    sessionStorage.setItem(CHUNK_LOAD_RELOAD_STORAGE_KEY, String(NOW_MS + 1));
    dispatchPreloadError();

    expect(reload).toHaveBeenCalledOnce();
    expect(storedReloadAt()).toBe(String(NOW_MS));

    dispatchPreloadError();

    expect(reload).toHaveBeenCalledOnce();
  });

  test("does not reload the page when writing `sessionStorage` throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    dispatchPreloadError();

    expect(reload).not.toHaveBeenCalled();
  });

  test("does not reload the page when reading `sessionStorage` throws", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    dispatchPreloadError();

    expect(reload).not.toHaveBeenCalled();
  });

  test("does not reload the page after the returned function stops listening", () => {
    stopListening();
    dispatchPreloadError();

    expect(reload).not.toHaveBeenCalled();
  });
});
