import { act, render } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { jsonBodyOfFirstRequest, respondWith } from "#/test-utils/fetch.ts";

import { playSuccessSound } from "../audio/sounds.ts";

import { useJoinWaitlist } from "./use-join-waitlist.ts";

import type { RequestToken } from "../turnstile/use-turnstile.ts";
import type { WaitlistFields } from "./membership.ts";
import type { WaitlistJoin } from "./use-join-waitlist.ts";

vi.mock("../audio/sounds.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal, {}),
);

const EMAIL_ADDRESS = "user@example.com";
const LIST = "List";
const SOURCE = "/collection/entry";

const fetchMock = vi.fn<typeof fetch>();
const requestToken = vi.fn<RequestToken>();
const onFailure = vi.fn<(message: string) => void>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  respondWith(fetchMock, 204);
  requestToken.mockReset();
  requestToken.mockResolvedValue("token");
  onFailure.mockReset();
  vi.mocked(playSuccessSound).mockClear();
});

function renderWaitlist({ list = LIST, source = SOURCE } = {}) {
  let waitlistJoin!: WaitlistJoin;

  function Harness() {
    waitlistJoin = useJoinWaitlist({ list, source, requestToken, onFailure });
    return null;
  }

  const { unmount } = render(<Harness />);

  const start = (fields: Partial<WaitlistFields> = {}) => waitlistJoin.join({ emailAddress: EMAIL_ADDRESS, ...fields });

  return {
    get state() {
      return waitlistJoin.state;
    },
    cancel: () => waitlistJoin.cancel(),
    unmount,
    start, // Left for the caller to await, for a test that reads the state mid-flight.
    join: (fields: Partial<WaitlistFields> = {}) =>
      act(async () => {
        await start(fields);
      }),
  };
}

test("a submission includes the email address, list, and source route", async () => {
  const waitlist = renderWaitlist();
  await waitlist.join();

  expect(jsonBodyOfFirstRequest(fetchMock)).toMatchObject({ emailAddress: EMAIL_ADDRESS, list: LIST, source: SOURCE });
});

test("a submission includes the source route as its list when `list` is whitespace-only", async () => {
  const waitlist = renderWaitlist({ list: "  " });
  await waitlist.join();

  expect(jsonBodyOfFirstRequest(fetchMock)).toMatchObject({ list: SOURCE });
});

test("a successful submission changes the state to `joined` and plays the success sound", async () => {
  const waitlist = renderWaitlist();

  expect(waitlist.state).toBe("idle");
  await waitlist.join();

  expect(waitlist.state).toBe("joined");
  expect(playSuccessSound).toHaveBeenCalled();
  expect(onFailure).not.toHaveBeenCalled();
});

test("the state remains `joining` until the request settles", async () => {
  let release: (response: Response) => void = () => undefined;

  fetchMock.mockReturnValue(
    new Promise<Response>((resolve) => {
      release = resolve;
    }),
  );

  const waitlist = renderWaitlist();

  let joined!: Promise<void>;

  act(() => {
    joined = waitlist.start();
  });

  expect(waitlist.state).toBe("joining");

  release(new Response(null, { status: 204 }));
  await act(async () => {
    await joined;
  });

  expect(waitlist.state).toBe("joined");
});

function startAwaitingToken(waitlist: ReturnType<typeof renderWaitlist>) {
  let provideToken: (token: string | null) => void = () => undefined;
  let joined!: Promise<void>;

  requestToken.mockReturnValue(
    new Promise((resolve) => {
      provideToken = resolve;
    }),
  );
  act(() => {
    joined = waitlist.start();
  });

  return (token: string | null) =>
    act(async () => {
      provideToken(token);
      await joined;
    });
}

test("canceling a submission returns the state to `idle` and does not send a request", async () => {
  const waitlist = renderWaitlist();
  const provideToken = startAwaitingToken(waitlist);

  act(() => waitlist.cancel());
  expect(waitlist.state).toBe("idle");

  await provideToken("token");

  expect(fetchMock).not.toHaveBeenCalled();
  expect(waitlist.state).toBe("idle");
  expect(onFailure).not.toHaveBeenCalled();
});

test("unmounting during a challenge does not send a request", async () => {
  const waitlist = renderWaitlist();
  const provideToken = startAwaitingToken(waitlist);

  waitlist.unmount();
  await provideToken(null);

  expect(fetchMock).not.toHaveBeenCalled();
  expect(playSuccessSound).not.toHaveBeenCalled();
});

test("unmounting during a request aborts it and ignores its result", async () => {
  let release: (response: Response) => void = () => undefined;

  fetchMock.mockReturnValue(
    new Promise<Response>((resolve) => {
      release = resolve;
    }),
  );

  const waitlist = renderWaitlist();

  let joined!: Promise<void>;

  await act(async () => {
    joined = waitlist.start();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
  });

  waitlist.unmount();

  expect(fetchMock.mock.calls[0]![1]?.signal?.aborted).toBe(true);

  release(new Response(null, { status: 204 }));
  await joined;

  expect(playSuccessSound).not.toHaveBeenCalled();
});

test("a failed submission returns the state to `idle` and reports the failure message", async () => {
  respondWith(fetchMock, 502);

  const waitlist = renderWaitlist();

  await waitlist.join();

  expect(waitlist.state).toBe("idle");
  expect(onFailure).toHaveBeenCalledWith(expect.stringMatching(/couldn’t be added to the list/));
});

test("an invalid submission reports its field error", async () => {
  respondWith(fetchMock, 400, { errors: { emailAddress: "That doesn’t look like an email address." } });

  const waitlist = renderWaitlist();

  await waitlist.join();

  expect(onFailure).toHaveBeenCalledWith("That doesn’t look like an email address.");
});

test("an invalid submission without a field error reports the default message", async () => {
  respondWith(fetchMock, 400, { errors: {} });

  const waitlist = renderWaitlist();

  await waitlist.join();

  expect(onFailure).toHaveBeenCalledWith(expect.stringMatching(/couldn’t be added to the list/));
});
