import { beforeEach, expect, test, vi } from "vitest";

import { API_ROUTES } from "#/api-routes.ts";
import { jsonBodyOfFirstRequest, respondWith } from "#/test-utils/fetch.ts";

import { TURNSTILE_TOKEN_HEADER } from "../turnstile/token.ts";

import { joinWaitlist } from "./client.ts";

import type { Membership } from "./membership.ts";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

const SUBMISSION: Membership = {
  emailAddress: "user@example.com",
  list: "List",
  source: "/collection/entry",
};
const TOKEN = "token";

test("the submission is posted as JSON to the endpoint", async () => {
  respondWith(fetchMock, 204);
  await joinWaitlist(SUBMISSION, TOKEN);

  const [url, init] = fetchMock.mock.calls[0]!;

  expect(url).toBe(API_ROUTES.waitlist);
  expect(init?.method).toBe("POST");
  expect(jsonBodyOfFirstRequest(fetchMock)).toEqual(SUBMISSION);
});

test.each([
  ["includes the token header", TOKEN, TOKEN],
  ["omits the token header when the token is `null`", null, null],
])("the request %s", async (_label, token, headerValue) => {
  respondWith(fetchMock, 204);
  await joinWaitlist(SUBMISSION, token);

  expect(new Headers(fetchMock.mock.calls[0]![1]?.headers).get(TURNSTILE_TOKEN_HEADER)).toBe(headerValue);
});

test.each([204, 200])("a %i response is treated as a recorded membership", async (status) => {
  respondWith(fetchMock, status);
  await expect(joinWaitlist(SUBMISSION, TOKEN)).resolves.toEqual({ status: "joined" });
});

test.each([
  [403, /verification failed/],
  [429, /too many lists/],
  [502, /couldn’t be added to the list/],
])("a %i response is treated as a failure with a message", async (status, message) => {
  respondWith(fetchMock, status);
  await expect(joinWaitlist(SUBMISSION, TOKEN)).resolves.toMatchObject({ status: "failed", message });
});

test("a network error is treated as a failure rather than thrown", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(joinWaitlist(SUBMISSION, TOKEN)).resolves.toMatchObject({ status: "failed" });
});

test("a 400 response is treated as an invalid submission with the field errors returned by the endpoint", async () => {
  respondWith(fetchMock, 400, { errors: { emailAddress: "That doesn’t look like an email address." } });

  await expect(joinWaitlist(SUBMISSION, TOKEN)).resolves.toEqual({
    status: "invalid",
    errors: { emailAddress: "That doesn’t look like an email address." },
  });
});

test("the abort signal is passed to the request", async () => {
  respondWith(fetchMock, 204);

  const controller = new AbortController();

  await joinWaitlist(SUBMISSION, TOKEN, controller.signal);

  expect(fetchMock.mock.calls[0]![1]?.signal).toBe(controller.signal);
});
