import type { DurableObjectState } from "cloudflare:workers";

const LIMIT_PARAMETER = "limit";
const DAILY_COUNT_KEY = "daily-count";

interface DailyCount {
  date: string;
  count: number;
}

/** Returns a request that counts one use against `limit`. A `DailyCounter` responds `429` once the limit is reached. */
export const countingRequest = (limit: number) =>
  new Request(`https://daily-counter.internal/?${LIMIT_PARAMETER}=${limit}`, { method: "POST" });

/**
 * Counts uses per UTC day in a Durable Object.
 *
 * Implements `fetch` without extending `DurableObject` so the Worker entry can load in Node during development and
 * prerendering, where the `cloudflare:workers` runtime import is unavailable.
 */
export class DailyCounter {
  readonly #storage: DurableObjectState["storage"];

  constructor({ storage }: DurableObjectState) {
    this.#storage = storage;
  }

  // The runtime does not deliver another request while this one waits for storage, so two requests cannot read the same
  // count.
  async fetch(request: Request): Promise<Response> {
    const limit = Number(new URL(request.url).searchParams.get(LIMIT_PARAMETER));
    const date = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
    const storedCount = await this.#storage.get<DailyCount>(DAILY_COUNT_KEY);
    const count = storedCount?.date === date ? storedCount.count : 0;

    if (count >= limit) {
      return new Response(null, { status: 429 });
    }

    await this.#storage.put<DailyCount>(DAILY_COUNT_KEY, { date, count: count + 1 });

    return new Response(null, { status: 204 });
  }
}
