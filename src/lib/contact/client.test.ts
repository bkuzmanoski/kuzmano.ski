import { beforeEach, describe, expect, test, vi } from "vitest";

import { API_ROUTES } from "#/api-routes.ts";
import { jsonBodyOfFirstRequest, respondWith } from "#/test-utils/fetch.ts";

import { TURNSTILE_TOKEN_HEADER } from "../turnstile/token.ts";

import { CONTACT_EMAIL_ADDRESS_STORAGE_KEY, readContactEmailAddress, sendMessage } from "./client.ts";

import type { RequestToken } from "../turnstile/use-turnstile.ts";
import type { ContactFields } from "./message.ts";

const fetchMock = vi.fn<typeof fetch>();
const requestToken = vi.fn<RequestToken>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  requestToken.mockReset();
  requestToken.mockResolvedValue(TOKEN);
});

const EMAIL_ADDRESS = "inbox@example.com";
const SUBMISSION: ContactFields = {
  from: "test@example.com",
  message: "Hello.",
};
const TOKEN = "token";
const SIGNAL = new AbortController().signal;

describe("readContactEmailAddress", () => {
  beforeEach(() => {
    respondWith(fetchMock, 200, { emailAddress: EMAIL_ADDRESS });
  });

  test("reads the email address from the contact endpoint", async () => {
    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBe(EMAIL_ADDRESS);
    expect(fetchMock.mock.calls[0]![0]).toBe(API_ROUTES.contact);
  });

  test("requests a token silently, and includes it in the request", async () => {
    await readContactEmailAddress(requestToken, SIGNAL);

    expect(requestToken).toHaveBeenCalledWith({ signal: SIGNAL, isSilent: true });
    expect(fetchMock.mock.calls[0]![1]?.headers).toMatchObject({ [TURNSTILE_TOKEN_HEADER]: TOKEN });
  });

  test("returns `null` without a request when there is no token", async () => {
    requestToken.mockResolvedValue(null);

    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("stores the email address for the session, and does not request it again on a second read", async () => {
    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBe(EMAIL_ADDRESS);
    expect(sessionStorage.getItem(CONTACT_EMAIL_ADDRESS_STORAGE_KEY)).toBe(EMAIL_ADDRESS);
    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBe(EMAIL_ADDRESS);
    expect(fetchMock).toHaveBeenCalledOnce(); // Reopening the contact window reads the email address again.
  });

  test("returns an email address already stored for the session without a request", async () => {
    sessionStorage.setItem(CONTACT_EMAIL_ADDRESS_STORAGE_KEY, EMAIL_ADDRESS);

    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBe(EMAIL_ADDRESS);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("passes the abort signal to the request", async () => {
    const controller = new AbortController();

    await readContactEmailAddress(requestToken, controller.signal);

    expect(fetchMock.mock.calls[0]![1]?.signal).toBe(controller.signal);
  });

  test.each([
    ["the request fails", () => fetchMock.mockRejectedValue(new Error("Offline."))],
    ["the endpoint refuses the read", () => respondWith(fetchMock, 403)],
    ["the response is not JSON", () => fetchMock.mockResolvedValue(new Response("nope", { status: 200 }))],
    ["the response has no email address", () => respondWith(fetchMock, 200, {})],
    ["the email address is not a string", () => respondWith(fetchMock, 200, { emailAddress: 42 })],
  ])("returns `null`, and does not store an email address for the session, when %s", async (_label, arrange) => {
    arrange();

    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBeNull();
    expect(sessionStorage.getItem(CONTACT_EMAIL_ADDRESS_STORAGE_KEY)).toBeNull(); // Not cached, so the next open retries.
  });

  test("returns the email address when session storage throws", async () => {
    const throwDenied = () => {
      throw new Error("Denied.");
    };
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(throwDenied);
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(throwDenied);

    await expect(readContactEmailAddress(requestToken, SIGNAL)).resolves.toBe(EMAIL_ADDRESS);

    setItem.mockRestore();
    getItem.mockRestore();
  });
});

describe("sendMessage", () => {
  test("posts the submission as JSON to the endpoint", async () => {
    respondWith(fetchMock, 204);
    await sendMessage(SUBMISSION, TOKEN);

    const [url, init] = fetchMock.mock.calls[0]!;

    expect(url).toBe(API_ROUTES.contact);
    expect(init?.method).toBe("POST");
    expect(jsonBodyOfFirstRequest(fetchMock)).toEqual(SUBMISSION);
  });

  test.each([
    ["includes the token header", TOKEN, TOKEN],
    ["omits the token header when the token is `null`", null, null],
  ])("%s", async (_label, token, headerValue) => {
    respondWith(fetchMock, 204);
    await sendMessage(SUBMISSION, token);

    expect(new Headers(fetchMock.mock.calls[0]![1]?.headers).get(TURNSTILE_TOKEN_HEADER)).toBe(headerValue);
  });

  test.each([204, 200])("treats a %i response as a successful send", async (status) => {
    respondWith(fetchMock, status);
    await expect(sendMessage(SUBMISSION, TOKEN)).resolves.toEqual({ status: "sent" });
  });

  test.each([
    [403, /verification failed/],
    [429, /too many messages/],
    [502, /couldn’t be sent/],
    [503, /couldn’t be sent/],
  ])("treats a %i response as a failure with a message", async (status, message) => {
    respondWith(fetchMock, status);
    await expect(sendMessage(SUBMISSION, TOKEN)).resolves.toMatchObject({ status: "failed", message });
  });

  test("treats a network error as a failure rather than throwing it", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(sendMessage(SUBMISSION, TOKEN)).resolves.toMatchObject({ status: "failed" });
  });

  test("treats a 400 response as an invalid submission with the field errors returned by the endpoint", async () => {
    respondWith(fetchMock, 400, { errors: { from: "That doesn’t look like an email address." } });
    await expect(sendMessage(SUBMISSION, TOKEN)).resolves.toEqual({
      status: "invalid",
      errors: { from: "That doesn’t look like an email address." },
    });
  });

  test("passes the abort signal to the request", async () => {
    respondWith(fetchMock, 204);

    const controller = new AbortController();

    await sendMessage(SUBMISSION, TOKEN, controller.signal);

    expect(fetchMock.mock.calls[0]![1]?.signal).toBe(controller.signal);
  });
});
