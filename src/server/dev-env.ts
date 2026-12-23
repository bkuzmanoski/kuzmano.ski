import { readFile, rm, writeFile } from "node:fs/promises";

import { parse } from "jsonc-parser";

import { DURABLE_OBJECTS_SECTION, EXPORTS_SECTION, UNVERIFIED_SUBMISSIONS_COUNTER_BINDING } from "./bindings.ts";
import { DailyCounter } from "./daily-counter.ts";

import type { DurableObjectNamespace, DurableObjectState, DurableObjectStub, WorkerEnv } from "cloudflare:workers";

const WRANGLER_CONFIG_PATH = "wrangler.jsonc";

// Wrangler resolves `.env` and the assets directory from the config's own directory, so the copy sits beside the
// original. Git ignores `*.local.*`, and the process ID prevents two dev servers from sharing a copy.
const PROXY_CONFIG_PATH = `wrangler.${process.pid}.local.json`;

function inMemoryStorage(): DurableObjectState["storage"] {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string) => Promise.resolve(values.get(key) as T | undefined),
    put: (key, value) => {
      values.set(key, value);
      return Promise.resolve();
    },
  };
}

// Matches the Workers runtime, which queues requests while a Durable Object waits for storage.
function serialized(stub: DurableObjectStub): DurableObjectStub {
  let previousResponse: Promise<unknown> = Promise.resolve();
  return {
    fetch: (request) => {
      const response = previousResponse.then(() => stub.fetch(request));

      previousResponse = response.catch(() => undefined);

      return response;
    },
  };
}

export function inProcessDailyCounters(): DurableObjectNamespace {
  const counters = new Map<string, DurableObjectStub>();
  return {
    getByName: (name) => {
      const counter = counters.get(name) ?? serialized(new DailyCounter({ storage: inMemoryStorage() }));

      counters.set(name, counter);

      return counter;
    },
  };
}

/**
 * Returns bindings for `vite dev`, with `DailyCounter` running in-process.
 *
 * The platform proxy cannot run this Worker's Durable Objects, so it uses a config copy without them to avoid warnings.
 */
export async function proxiedEnv(): Promise<WorkerEnv> {
  const { getPlatformProxy } = await import("wrangler"); // Imported on use, as Wrangler does not load under jsdom.
  const config = parse(await readFile(WRANGLER_CONFIG_PATH, "utf8")) as Record<string, unknown>;

  await writeFile(
    PROXY_CONFIG_PATH,
    JSON.stringify({ ...config, [DURABLE_OBJECTS_SECTION]: undefined, [EXPORTS_SECTION]: undefined }),
  );

  try {
    const { env } = await getPlatformProxy<WorkerEnv>({ configPath: PROXY_CONFIG_PATH });
    return { ...env, [UNVERIFIED_SUBMISSIONS_COUNTER_BINDING]: inProcessDailyCounters() };
  } finally {
    await rm(PROXY_CONFIG_PATH, { force: true });
  }
}
