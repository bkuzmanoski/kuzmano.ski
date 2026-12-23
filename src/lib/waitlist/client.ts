import { API_ROUTES } from "#/api-routes.ts";

import { postSubmission } from "../forms/client.ts";
import { turnstileTokenHeaders } from "../turnstile/token.ts";

import type { InvalidResult } from "../forms/client.ts";
import type { Membership, WaitlistFields } from "./membership.ts";

const UNVERIFIED_MESSAGE =
  "You couldn’t be added to the list because verification failed. Turn off any content blockers and try again, or wait until tomorrow.";
const RATE_LIMITED_MESSAGE = "You’ve tried to join too many lists. Try again later.";
const UNAVAILABLE_MESSAGE = "You couldn’t be added to the list. Try again later.";

export type JoinResult =
  | { status: "joined" }
  | InvalidResult<WaitlistFields> // The server refused what the form let through (i.e. the two schemas disagree).
  | { status: "failed"; message: string };

/** Records a membership. A repeat join succeeds without adding a second row. */
export async function joinWaitlist(
  submission: Membership,
  turnstileToken: string | null,
  signal?: AbortSignal,
): Promise<JoinResult> {
  const outcome = await postSubmission<WaitlistFields>(API_ROUTES.waitlist, submission, {
    headers: turnstileTokenHeaders(turnstileToken),
    messages: { 403: UNVERIFIED_MESSAGE, 429: RATE_LIMITED_MESSAGE },
    fallbackMessage: UNAVAILABLE_MESSAGE, // Notion unavailability returns 502; the fallback already tells users to try again later.
    signal,
  });

  return outcome.status === "accepted" ? { status: "joined" } : outcome;
}
