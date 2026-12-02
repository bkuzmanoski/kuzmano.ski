import { SESSION_STORAGE, readStored, writeStored } from "./storage.ts";

/** Session storage key for the latest chunk-load reload timestamp, in milliseconds since the epoch. */
export const CHUNK_LOAD_RELOAD_STORAGE_KEY = "chunk-load-reload";

/** Minimum interval between reloads, preventing a reload loop when a failure persists. */
export const MIN_RELOAD_INTERVAL_MS = 60_000;

/**
 * Reloads the page on `vite:preloadError` (a failed chunk import or stylesheet preload) and returns a function that
 * stops listening.
 *
 * After a deployment replaces hashed chunks, or while an edge serves a document and its chunks from different
 * deployments, reloading fetches a matching document and chunk set.
 *
 * Skips reloading while offline, within `MIN_RELOAD_INTERVAL_MS` of the previous reload, or when session storage cannot
 * persist the timestamp. Does not call `preventDefault`, as Vite would then resolve the import to `undefined` instead
 * of rejecting it. The rejection can therefore mount the router's error page, which reports the error, before the
 * reload unloads the page.
 */
export function reloadOnChunkLoadFailure(reloadPage = () => location.reload()): () => void {
  const reloadAfterFailure = () => {
    if (!navigator.onLine) {
      return; // Reloading offline would replace the site with the browser's offline page.
    }

    const reloadAtMs = Date.now();
    const storedPreviousReloadAt = readStored(CHUNK_LOAD_RELOAD_STORAGE_KEY, SESSION_STORAGE);

    if (storedPreviousReloadAt !== null) {
      const previousReloadAtMs = Number(storedPreviousReloadAt);

      // A previous reload later than now means the clock stepped back. Reloading records the current time, so the
      // interval applies again from the next failure instead of until the clock passes the stored time.
      if (reloadAtMs >= previousReloadAtMs && reloadAtMs - previousReloadAtMs < MIN_RELOAD_INTERVAL_MS) {
        return;
      }
    }

    const serializedReloadAt = String(reloadAtMs);

    writeStored(CHUNK_LOAD_RELOAD_STORAGE_KEY, serializedReloadAt, SESSION_STORAGE);

    // Confirm the timestamp persisted before reloading so unavailable storage does not cause a reload loop.
    if (readStored(CHUNK_LOAD_RELOAD_STORAGE_KEY, SESSION_STORAGE) === serializedReloadAt) {
      reloadPage();
    }
  };

  window.addEventListener("vite:preloadError", reloadAfterFailure);

  return () => window.removeEventListener("vite:preloadError", reloadAfterFailure);
}
