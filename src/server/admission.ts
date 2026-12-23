import { errorMessageOf } from "#/lib/errors.ts";
import type { TurnstileAction } from "#/lib/turnstile/token.ts";

import { UNVERIFIED_SUBMISSIONS_COUNTER_BINDING } from "./bindings.ts";
import { countingRequest } from "./daily-counter.ts";
import { logServerEvent } from "./log.ts";
import { readBindings } from "./read-bindings.ts";
import { tokenVerdictFor } from "./turnstile.ts";

export const UNVERIFIED_SUBMISSIONS_PER_DAY = 20;

/**
 * `unverified` admits a submission without an accepted token while the form is under its daily cap, and `refused` means
 * the cap is reached. A token that could not be checked counts as not accepted.
 */
export type Admission = "admitted" | "unverified" | "refused";

async function isWithinDailyCap(action: TurnstileAction): Promise<boolean> {
  const bindings = await readBindings("daily_counter_binding_missing", [UNVERIFIED_SUBMISSIONS_COUNTER_BINDING]);

  if (!bindings) {
    return true;
  }

  try {
    const { status } = await bindings[UNVERIFIED_SUBMISSIONS_COUNTER_BINDING].getByName(action).fetch(
      countingRequest(UNVERIFIED_SUBMISSIONS_PER_DAY),
    );
    return status !== 429;
  } catch (error) {
    logServerEvent("daily_counter_failed", { action, message: errorMessageOf(error) });
    return true;
  }
}

/**
 * Decides whether to accept a submission by its Turnstile token.
 *
 * Fails open. A submission whose token is missing, rejected, or cannot be checked is still admitted, up to a daily cap.
 */
export async function admissionOf(request: Request, action: TurnstileAction): Promise<Admission> {
  if ((await tokenVerdictFor(request, action)) === "accepted") {
    return "admitted";
  }

  if (await isWithinDailyCap(action)) {
    return "unverified";
  }

  logServerEvent("unverified_submission_refused", { action, limit: UNVERIFIED_SUBMISSIONS_PER_DAY });

  return "refused";
}
