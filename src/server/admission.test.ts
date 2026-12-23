import { beforeEach, describe, expect, test, vi } from "vitest";

import { workerEnvState as env } from "#/test-utils/worker-env.ts";

import { UNVERIFIED_SUBMISSIONS_PER_DAY, admissionOf } from "./admission.ts";
import { UNVERIFIED_SUBMISSIONS_COUNTER_BINDING } from "./bindings.ts";
import { countingRequest } from "./daily-counter.ts";

import type { TokenVerdict } from "./turnstile.ts";
import type { DurableObjectNamespace, DurableObjectStub } from "cloudflare:workers";

const tokenVerdictFor = vi.hoisted(() => vi.fn<() => Promise<TokenVerdict>>());

vi.mock("./env.ts", async () => (await import("#/test-utils/worker-env.ts")).workerEnvMock());
vi.mock("./turnstile.ts", () => ({ tokenVerdictFor }));

const fetchFromCounter = vi.fn<DurableObjectStub["fetch"]>();
const getByName = vi.fn<DurableObjectNamespace["getByName"]>();

const respondFromCounter = (status: number) => {
  fetchFromCounter.mockResolvedValue(new Response(null, { status }));
};

beforeEach(() => {
  tokenVerdictFor.mockReset();
  tokenVerdictFor.mockResolvedValue("rejected");
  fetchFromCounter.mockReset();
  respondFromCounter(204);
  getByName.mockReset();
  getByName.mockReturnValue({ fetch: fetchFromCounter });
  env.current = { [UNVERIFIED_SUBMISSIONS_COUNTER_BINDING]: { getByName } };
  vi.spyOn(console, "error").mockReturnValue();
});

const REQUEST = new Request("https://example.com/api/endpoint", { method: "POST" });

describe("admissionOf", () => {
  test("returns `admitted` for an accepted token, without counting the submission", async () => {
    tokenVerdictFor.mockResolvedValue("accepted");

    await expect(admissionOf(REQUEST, "contact")).resolves.toBe("admitted");
    expect(fetchFromCounter).not.toHaveBeenCalled();
  });

  test.each(["rejected", "unavailable"] as const)(
    "returns `unverified` for a token verdict of `%s` under the daily cap",
    async (verdict) => {
      tokenVerdictFor.mockResolvedValue(verdict);

      await expect(admissionOf(REQUEST, "contact")).resolves.toBe("unverified");
      expect(fetchFromCounter.mock.calls[0]![0].url).toBe(countingRequest(UNVERIFIED_SUBMISSIONS_PER_DAY).url);
    },
  );

  test("returns `refused` and logs the refusal once the daily cap is reached", async () => {
    respondFromCounter(429);

    await expect(admissionOf(REQUEST, "contact")).resolves.toBe("refused");
    expect(console.error).toHaveBeenCalledWith(
      expect.objectContaining({ event: "unverified_submission_refused", action: "contact" }),
    );
  });

  test("counts each form's unverified submissions separately", async () => {
    await admissionOf(REQUEST, "contact");
    await admissionOf(REQUEST, "waitlist");

    expect(getByName.mock.calls).toEqual([["contact"], ["waitlist"]]);
  });

  test.each([
    ["there is no counter binding", "daily_counter_binding_missing", () => (env.current = {})],
    ["the counter throws", "daily_counter_failed", () => fetchFromCounter.mockRejectedValue(new Error("Overloaded."))],
  ])("returns `unverified` and logs the failure when %s", async (_label, event, arrange) => {
    arrange();

    await expect(admissionOf(REQUEST, "contact")).resolves.toBe("unverified");
    expect(console.error).toHaveBeenCalledWith(expect.objectContaining({ event }));
  });
});
