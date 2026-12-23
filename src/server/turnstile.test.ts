import { beforeEach, describe, expect, test, vi } from "vitest";

import { TURNSTILE_TOKEN_HEADER } from "#/lib/turnstile/token.ts";
import { workerEnvState as env } from "#/test-utils/worker-env.ts";

import { TURNSTILE_SECRET_KEY_BINDING } from "./bindings.ts";
import { tokenVerdictFor } from "./turnstile.ts";

vi.mock("./env.ts", async () => (await import("#/test-utils/worker-env.ts")).workerEnvMock());

const SECRET_KEY = "secret-key";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  env.current = { [TURNSTILE_SECRET_KEY_BINDING]: SECRET_KEY };
  vi.spyOn(console, "error").mockReturnValue();
});

const TOKEN = "token";
const ACTION = "contact";

const respondWithVerification = (verification: unknown, status = 200) => {
  fetchMock.mockResolvedValue(Response.json(verification, { status }));
};
const verdictFor = (token: string | null) =>
  tokenVerdictFor(
    new Request("https://example.com/api/endpoint", {
      headers: token === null ? {} : { [TURNSTILE_TOKEN_HEADER]: token },
    }),
    ACTION,
  );

describe("tokenVerdictFor", () => {
  test("returns `accepted` for a token that Siteverify accepts, checked with the secret key", async () => {
    respondWithVerification({ success: true, action: ACTION });

    await expect(verdictFor(TOKEN)).resolves.toBe("accepted");
    expect(JSON.parse(fetchMock.mock.calls[0]![1]?.body as string)).toEqual({ secret: SECRET_KEY, response: TOKEN });
  });

  // Cloudflare's test secret keys return a verification without an action.
  test.each([
    ["accepted", "development", true],
    ["rejected", "production", false],
  ])("returns `%s` for a verification without an action in %s", async (verdict, _environment, isDevelopment) => {
    vi.stubEnv("DEV", isDevelopment);
    respondWithVerification({ success: true });

    await expect(verdictFor(TOKEN)).resolves.toBe(verdict);
  });

  test("returns `rejected` for a token issued for another form", async () => {
    respondWithVerification({ success: true, action: "waitlist" });
    await expect(verdictFor(TOKEN)).resolves.toBe("rejected");
  });

  test.each([
    ["without a token", null],
    ["with a token that exceeds the maximum length", "a".repeat(2_049)],
  ])("returns `rejected` for a request %s, without calling Siteverify", async (_label, token) => {
    await expect(verdictFor(token)).resolves.toBe("rejected");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test.each(["invalid-input-response", "timeout-or-duplicate"])(
    "returns `rejected` for the `%s` error code, without logging",
    async (errorCode) => {
      respondWithVerification({ success: false, "error-codes": [errorCode] });

      await expect(verdictFor(TOKEN)).resolves.toBe("rejected");
      expect(console.error).not.toHaveBeenCalled();
    },
  );

  test.each([
    [
      "the secret key is wrong",
      () => respondWithVerification({ success: false, "error-codes": ["invalid-input-secret"] }, 400),
    ],
    [
      "Siteverify has an internal error",
      () => respondWithVerification({ success: false, "error-codes": ["internal-error"] }),
    ],
    ["the response is not JSON", () => fetchMock.mockResolvedValue(new Response("Bad gateway", { status: 502 }))],
    ["Siteverify cannot be reached", () => fetchMock.mockRejectedValue(new Error("Timed out."))],
  ])("returns `unavailable` and logs the failure when %s", async (_label, arrange) => {
    arrange();

    await expect(verdictFor(TOKEN)).resolves.toBe("unavailable");
    expect(console.error).toHaveBeenCalledWith(expect.objectContaining({ event: "turnstile_verification_failed" }));
  });

  test("returns `unavailable` and logs the missing binding when there is no secret key", async () => {
    env.current = {};

    await expect(verdictFor(TOKEN)).resolves.toBe("unavailable");
    expect(console.error).toHaveBeenCalledWith(expect.objectContaining({ event: "turnstile_binding_missing" }));
  });
});
