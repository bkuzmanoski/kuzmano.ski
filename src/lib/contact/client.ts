import { API_ROUTES } from "#/api-routes.ts";

import { postSubmission } from "../forms/client.ts";
import { isRecord } from "../guards.ts";
import { SESSION_STORAGE, readStored, writeStored } from "../storage.ts";
import { turnstileTokenHeaders } from "../turnstile/token.ts";

import type { InvalidResult } from "../forms/client.ts";
import type { RequestToken } from "../turnstile/use-turnstile.ts";
import type { ContactFields } from "./message.ts";

export const CONTACT_EMAIL_ADDRESS_STORAGE_KEY = "contact-email-address";

/**
 * Reads the published contact email address from the current session, or from the server if the session does not have
 * it, which requires a Turnstile token. Returns `null` when it cannot be read, or when the challenge would interrupt
 * the user.
 */
export async function readContactEmailAddress(requestToken: RequestToken, signal: AbortSignal): Promise<string | null> {
  const cachedEmailAddress = readStored(CONTACT_EMAIL_ADDRESS_STORAGE_KEY, SESSION_STORAGE);

  if (cachedEmailAddress !== null) {
    return cachedEmailAddress;
  }

  const turnstileToken = await requestToken({ signal, isSilent: true });

  if (turnstileToken === null) {
    return null;
  }

  try {
    const response = await fetch(API_ROUTES.contact, {
      headers: { accept: "application/json", ...turnstileTokenHeaders(turnstileToken) },
      signal,
    });

    if (!response.ok) {
      return null;
    }

    const body: unknown = await response.json();

    if (!isRecord(body) || typeof body.emailAddress !== "string") {
      return null;
    }

    writeStored(CONTACT_EMAIL_ADDRESS_STORAGE_KEY, body.emailAddress, SESSION_STORAGE);

    return body.emailAddress;
  } catch {
    return null;
  }
}

export const SEND_FAILED_MESSAGE = "Your message couldn’t be sent.";

const UNVERIFIED_MESSAGE =
  "Your message couldn’t be sent because verification failed. Turn off any content blockers and try again, or wait until tomorrow.";
const RATE_LIMITED_MESSAGE = "You’ve sent too many messages. Try again later.";
const UNAVAILABLE_MESSAGE = "Your message couldn’t be sent. Try again, or write directly instead.";
const QUOTA_EXCEEDED_MESSAGE = "Your message couldn’t be sent. Try again later, or write directly instead.";

export type SendResult =
  | { status: "sent" }
  | InvalidResult<ContactFields> // The server refused what the form let through (i.e. the two schemas disagree).
  | { status: "failed"; message: string };

export async function sendMessage(
  submission: ContactFields,
  turnstileToken: string | null,
  signal?: AbortSignal,
): Promise<SendResult> {
  const outcome = await postSubmission<ContactFields>(API_ROUTES.contact, submission, {
    headers: turnstileTokenHeaders(turnstileToken),
    messages: {
      403: UNVERIFIED_MESSAGE,
      429: RATE_LIMITED_MESSAGE,
      // A 503 means the send quota has run out, so its message says to try later rather than again now.
      503: QUOTA_EXCEEDED_MESSAGE,
    },
    fallbackMessage: UNAVAILABLE_MESSAGE,
    signal,
  });

  return outcome.status === "accepted" ? { status: "sent" } : outcome;
}
