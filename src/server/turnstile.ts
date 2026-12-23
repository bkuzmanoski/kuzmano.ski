import { errorMessageOf } from "#/lib/errors.ts";
import { isRecord } from "#/lib/guards.ts";
import { readJson } from "#/lib/json.ts";
import { TURNSTILE_TOKEN_HEADER } from "#/lib/turnstile/token.ts";
import type { TurnstileAction } from "#/lib/turnstile/token.ts";

import { TURNSTILE_SECRET_KEY_BINDING } from "./bindings.ts";
import { logServerEvent } from "./log.ts";
import { readBindings } from "./read-bindings.ts";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const REQUEST_TIMEOUT_MS = 5_000;
const TOKEN_MAX_LENGTH = 2_048;

// Siteverify error codes caused by the token itself; any other code logs as a service or configuration failure.
const TOKEN_ERROR_CODES: ReadonlySet<unknown> = new Set(["invalid-input-response", "timeout-or-duplicate"]);

/**
 * `rejected` means the request has no token, or one that Siteverify refused. `unavailable` means the token could not be
 * checked, so the sender may or may not be a person.
 */
export type TokenVerdict = "accepted" | "rejected" | "unavailable";

export async function tokenVerdictFor(request: Request, action: TurnstileAction): Promise<TokenVerdict> {
  const token = request.headers.get(TURNSTILE_TOKEN_HEADER);

  if (!token || token.length > TOKEN_MAX_LENGTH) {
    return "rejected";
  }

  const bindings = await readBindings("turnstile_binding_missing", [TURNSTILE_SECRET_KEY_BINDING]);

  if (!bindings) {
    return "unavailable";
  }

  let response: Response;

  try {
    response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: bindings[TURNSTILE_SECRET_KEY_BINDING], response: token }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    logServerEvent("turnstile_verification_failed", { message: errorMessageOf(error) });
    return "unavailable";
  }

  const verification = await readJson(response);

  if (isRecord(verification) && verification.success === true) {
    // The test secret keys return no action (see `/.env.example`). They also accept a token that anyone can copy from
    // Cloudflare's documentation, so production rejects a verification without an action.
    const isTestVerification = import.meta.env.DEV && verification.action === undefined;
    return isTestVerification || verification.action === action ? "accepted" : "rejected";
  }

  const errorCodes: ReadonlyArray<unknown> =
    isRecord(verification) && Array.isArray(verification["error-codes"]) ? verification["error-codes"] : [];

  if (errorCodes.some((errorCode) => TOKEN_ERROR_CODES.has(errorCode))) {
    return "rejected";
  }

  logServerEvent("turnstile_verification_failed", { status: response.status, errorCodes });

  return "unavailable";
}
