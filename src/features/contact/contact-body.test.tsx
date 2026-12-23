import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { PRIVACY_ROUTE } from "#/config/navigation.ts";
import { CHARACTER_COUNT_VISIBLE_FROM } from "#/lib/contact/character-count.ts";
import { MESSAGE_MAX_LENGTH } from "#/lib/contact/message.ts";
import type { TokenRequest } from "#/lib/turnstile/request-token.ts";
import { TURNSTILE_TOKEN_HEADER } from "#/lib/turnstile/token.ts";
import type { CloseGuard } from "#/lib/window-manager/close-guards.ts";
import { descriptionTextOf } from "#/test-utils/accessibility.ts";
import { renderInRouterContext } from "#/test-utils/router-context.tsx";

import { ContactBody, SENDING_MESSAGE } from "./contact-body.tsx";

const fetchMock = vi.fn<typeof fetch>();
const requestTurnstileToken = vi.hoisted(() => vi.fn<(request: TokenRequest) => Promise<string | null>>());
const playErrorSound = vi.hoisted(() => vi.fn());
const playSuccessSound = vi.hoisted(() => vi.fn());
const playInputScrollSound = vi.hoisted(() => vi.fn());
const silenceScrollAt = vi.hoisted(() => vi.fn());
const closeWindow = vi.hoisted(() => vi.fn());
const forceCloseWindow = vi.hoisted(() => vi.fn());
const closeGuardRef = vi.hoisted(() => ({ current: null as CloseGuard | null }));

vi.mock("#/lib/window-manager/use-close-window.ts", () => ({
  useCloseWindow: () => closeWindow,
  useCloseGuard: (closeGuard: CloseGuard) => {
    closeGuardRef.current = closeGuard;
    return forceCloseWindow;
  },
}));
vi.mock("#/lib/turnstile/request-token.ts", () => ({ requestTurnstileToken }));
vi.mock("#/lib/audio/scroll.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal, {
    playInputScrollSound,
    silenceScrollAt,
  }),
);
vi.mock("#/lib/audio/sounds.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal, { playErrorSound, playSuccessSound }),
);

let publishEmailAddress: (response: Response) => void;
let respondToSendMessage: (response: Response) => void;
let sendResponse: Promise<Response>;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);

  const emailAddressResponse = new Promise<Response>((resolve) => {
    publishEmailAddress = resolve;
  });

  sendResponse = Promise.resolve(new Response(null, { status: 204 }));
  respondToSendMessage = (response) => {
    sendResponse = Promise.resolve(response);
  };

  fetchMock.mockReset();
  fetchMock.mockImplementation((_input, request) => (request?.method === "POST" ? sendResponse : emailAddressResponse));

  requestTurnstileToken.mockReset();
  requestTurnstileToken.mockResolvedValue(TOKEN);

  playErrorSound.mockClear();
  playSuccessSound.mockClear();
  playInputScrollSound.mockClear();
  silenceScrollAt.mockClear();

  closeWindow.mockReset();
  closeWindow.mockImplementation(() => {
    if (closeGuardRef.current?.() !== true) {
      forceCloseWindow();
    }
  });

  forceCloseWindow.mockClear();
  closeGuardRef.current = null;
});

const CONTACT_EMAIL_ADDRESS = "inbox@example.com";
const TOKEN = "token";

const tokenHeaderOf = (request: RequestInit | undefined) => new Headers(request?.headers).get(TURNSTILE_TOKEN_HEADER);
const emailAddressReads = () => fetchMock.mock.calls.filter(([, request]) => request?.method !== "POST");
const sendMessageCalls = () => fetchMock.mock.calls.filter(([, request]) => request?.method === "POST");

async function readEmailAddress() {
  await waitFor(() => expect(emailAddressReads()).not.toHaveLength(0));
  publishEmailAddress(
    new Response(JSON.stringify({ emailAddress: CONTACT_EMAIL_ADDRESS }), {
      headers: { "content-type": "application/json" },
    }),
  );
  await waitFor(() => expect(button("Copy to Clipboard").hasAttribute("disabled")).toBe(false));
}

async function startInteractiveChallenge() {
  let settle: (token: string | null) => void = () => undefined;

  requestTurnstileToken.mockImplementation(({ signal, onInteractionChange }) =>
    onInteractionChange
      ? new Promise((resolve) => {
          settle = (token) => {
            onInteractionChange(false);
            resolve(token);
          };
          signal.addEventListener("abort", () => settle(null));
          onInteractionChange(true);
        })
      : Promise.resolve(null),
  );

  const { unmount } = renderInRouterContext(<ContactBody />);

  compose();
  button("Send").focus();
  fireEvent.click(button("Send"));
  await screen.findByRole("alertdialog", { name: /Verify you are human/ });

  return {
    unmount,
    complete: () =>
      act(async () => {
        settle(TOKEN);
        await Promise.resolve();
      }),
  };
}

const input = (label: string) => screen.getByLabelText(label);
const button = (name: string) => screen.getByRole("button", { name });
const alertButton = (name: string) => within(screen.getByRole("alertdialog")).getByRole("button", { name });
const loadingIndicator = () => screen.queryByRole("img", { name: SENDING_MESSAGE });
const liveRegionsWithText = () => screen.getAllByRole("status").filter((region) => region.textContent !== "");

const fill = (label: string, value: string) => {
  fireEvent.change(input(label), { target: { value } });
};

function compose() {
  fill("From:", "test@example.com");
  fill("Message:", "Hello.");
}

async function submit() {
  fireEvent.click(button("Send"));
  await waitFor(() => expect(sendMessageCalls()).not.toHaveLength(0));
}

test("the `From:` field has the `data-initial-focus` attribute", () => {
  renderInRouterContext(<ContactBody />);
  expect(input("From:").hasAttribute("data-initial-focus")).toBe(true); // The window focuses the marked element when it opens (see `window.test.tsx`).
});

test("the copy button copies the email address that was read", async () => {
  const writeText = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);

  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  renderInRouterContext(<ContactBody />);
  await readEmailAddress();
  fireEvent.click(button("Copy to Clipboard"));

  await waitFor(() => expect(writeText).toHaveBeenCalledWith(CONTACT_EMAIL_ADDRESS));
});

test("reopening the window reuses the email address read earlier in the session", async () => {
  const { unmount } = renderInRouterContext(<ContactBody />);

  await readEmailAddress();

  expect(emailAddressReads()).toHaveLength(1);

  unmount();
  renderInRouterContext(<ContactBody />);

  await waitFor(() => expect(button("Copy to Clipboard").hasAttribute("disabled")).toBe(false));
  expect(emailAddressReads()).toHaveLength(1);
});

test("a window without a contact email address still sends messages", async () => {
  renderInRouterContext(<ContactBody />);
  compose();
  await submit();

  expect(button("Copy to Clipboard").hasAttribute("disabled")).toBe(true);
  expect(await screen.findByText("Message sent!")).toBeDefined();
});

test("the message field is a `<textarea>` named by its label", () => {
  renderInRouterContext(<ContactBody />);
  expect(input("Message:").tagName).toBe("TEXTAREA");
});

test("a scroll that follows a caret-moving key does not play the scroll sound", () => {
  renderInRouterContext(<ContactBody />);
  const field = input("Message:");

  fireEvent.keyDown(field, { key: "ArrowDown" });
  fireEvent.scroll(field);

  expect(silenceScrollAt).toHaveBeenCalledWith(field);
  expect(playInputScrollSound).not.toHaveBeenCalled();
});

test("a scroll that does not follow a caret-moving key plays the scroll sound", () => {
  renderInRouterContext(<ContactBody />);
  const field = input("Message:");

  fireEvent.scroll(field);

  expect(playInputScrollSound).toHaveBeenCalledWith(field);
  expect(silenceScrollAt).not.toHaveBeenCalled();
});

test("sending an incomplete message shows an alert and does not submit", () => {
  renderInRouterContext(<ContactBody />);

  fireEvent.click(button("Send"));

  expect(playErrorSound).toHaveBeenCalledOnce();
  expect(sendMessageCalls()).toHaveLength(0);

  const alert = screen.getByRole("alertdialog");

  expect(within(alert).getByText("Enter your email address.")).toBeDefined();
});

test("dismissing a validation alert focuses the first invalid field once the alert has closed", () => {
  renderInRouterContext(<ContactBody />);

  fill("From:", "test@example.com");
  fireEvent.click(button("Send"));

  const alert = screen.getByRole<HTMLDialogElement>("alertdialog");
  const field = input("Message:");
  const isAlertOpenWhenFocused: Array<boolean> = [];

  vi.spyOn(field, "focus").mockImplementation(() => {
    isAlertOpenWhenFocused.push(alert.open);
    HTMLElement.prototype.focus.call(field);
  });
  fireEvent.click(alertButton("OK"));

  expect(isAlertOpenWhenFocused).toEqual([false]);
  expect(document.activeElement).toBe(field);
});

test("dismissing a validation alert marks the invalid field with its field error and does not show the loading indicator", () => {
  renderInRouterContext(<ContactBody />);

  fireEvent.click(button("Send"));
  fireEvent.click(alertButton("OK"));

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(loadingIndicator()).toBeNull();
  expect(input("From:").getAttribute("aria-invalid")).toBe("true");
  expect(descriptionTextOf(input("From:"))).toBe("Enter your email address.");
});

test("an invalid email address is marked with its field error on blur, which clears when the address is corrected", () => {
  renderInRouterContext(<ContactBody />);

  fill("From:", "nope");

  expect(input("From:").hasAttribute("aria-invalid")).toBe(false);

  fireEvent.blur(input("From:"));

  expect(input("From:").getAttribute("aria-invalid")).toBe("true");
  expect(descriptionTextOf(input("From:"))).toBe("That doesn’t look like an email address.");

  fill("From:", "test@example.com");

  expect(input("From:").hasAttribute("aria-invalid")).toBe(false);
  expect(descriptionTextOf(input("From:"))).toBeNull();
});

test("the message character count appears once the remaining characters drop to the visibility threshold", () => {
  renderInRouterContext(<ContactBody />);

  fill("Message:", "a".repeat(100));

  expect(screen.queryByText((MESSAGE_MAX_LENGTH - 100).toLocaleString())).toBeNull();

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH - 10));

  expect(screen.getByText("10")).toBeDefined();
});

test("a message that exceeds the length limit shows the excess character count and cannot be sent", () => {
  renderInRouterContext(<ContactBody />);

  fill("From:", "test@example.com");
  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH + 5));

  expect(screen.getByText("-5")).toBeDefined();

  fireEvent.click(button("Send"));

  expect(sendMessageCalls()).toHaveLength(0);
  expect(
    within(screen.getByRole("alertdialog")).getByText(
      `Keep your message under ${MESSAGE_MAX_LENGTH.toLocaleString()} characters.`,
    ),
  ).toBeDefined();
});

test("the message field is described by the character count while the count is visible", () => {
  renderInRouterContext(<ContactBody />);

  expect(descriptionTextOf(input("Message:"))).toBeNull();

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH - 10));

  expect(descriptionTextOf(input("Message:"))).toBe("10 characters left");

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH + 1));

  expect(descriptionTextOf(input("Message:"))).toBe("1 character over the limit");
});

test("the character count replaces the privacy link while the count is visible", () => {
  renderInRouterContext(<ContactBody />);
  const privacyLink = () => screen.queryByRole("link");

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH - CHARACTER_COUNT_VISIBLE_FROM - 1));

  expect(privacyLink()?.getAttribute("href")).toBe(PRIVACY_ROUTE);
  expect(descriptionTextOf(input("Message:"))).toBeNull();

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH - CHARACTER_COUNT_VISIBLE_FROM));

  expect(privacyLink()).toBeNull();
  expect(descriptionTextOf(input("Message:"))).not.toBeNull();
});

test("the message field is described by its field error and then the character count", () => {
  renderInRouterContext(<ContactBody />);

  fill("From:", "test@example.com");
  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH + 1));
  fireEvent.click(button("Send"));
  fireEvent.click(alertButton("OK"));

  expect(descriptionTextOf(input("Message:"))).toBe(
    `Keep your message under ${MESSAGE_MAX_LENGTH.toLocaleString()} characters. 1 character over the limit`,
  );
});

test("the message character count's status changes only when the count crosses the visibility threshold or the limit", () => {
  renderInRouterContext(<ContactBody />);
  fill("Message:", "a".repeat(100));

  expect(liveRegionsWithText()).toEqual([]);

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH - CHARACTER_COUNT_VISIBLE_FROM));

  const [thresholdStatus] = liveRegionsWithText().map((region) => region.textContent);

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH - 10));

  expect(liveRegionsWithText().map((region) => region.textContent)).toEqual([thresholdStatus]);

  fill("Message:", "a".repeat(MESSAGE_MAX_LENGTH + 1));

  expect(liveRegionsWithText().map((region) => region.textContent)).not.toEqual([thresholdStatus]);
});

test("the `To:` row shows the email address as text rather than in a form field", async () => {
  renderInRouterContext(<ContactBody />);
  await readEmailAddress();

  expect(screen.getByText(CONTACT_EMAIL_ADDRESS).closest("input, textarea, label")).toBeNull();
  expect(screen.queryByLabelText("To:")).toBeNull();
});

test("a successful submission shows a confirmation, plays the message sent sound, and clears the form", async () => {
  renderInRouterContext(<ContactBody />);
  compose();
  await submit();

  const body = sendMessageCalls()[0]![1]!.body as string;

  expect(JSON.parse(body)).toMatchObject({
    from: "test@example.com",
    message: "Hello.",
  });

  expect(await screen.findByRole("alertdialog")).toBeDefined();
  expect(screen.getByText("Message sent!")).toBeDefined();
  expect(playSuccessSound).toHaveBeenCalledOnce();

  fireEvent.click(alertButton("OK"));

  expect((input("From:") as HTMLInputElement).value).toBe("");
  expect((input("Message:") as HTMLTextAreaElement).value).toBe("");
});

test("dismissing the sent confirmation closes the window", async () => {
  renderInRouterContext(<ContactBody />);
  compose();
  await submit();
  await screen.findByRole("alertdialog");
  fireEvent.click(alertButton("OK"));

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(closeWindow).toHaveBeenCalledOnce();
  expect(forceCloseWindow).toHaveBeenCalledOnce();
});

test("a failed submission shows an error and preserves the message", async () => {
  renderInRouterContext(<ContactBody />);
  await readEmailAddress();

  respondToSendMessage(new Response(null, { status: 502 }));
  compose();

  await submit();

  expect(
    await screen.findByText(
      `Your message couldn’t be sent. Try again, or write directly instead. You can write directly to ${CONTACT_EMAIL_ADDRESS} instead.`,
    ),
  ).toBeDefined();
  expect(playErrorSound).toHaveBeenCalledOnce();
  expect(playSuccessSound).not.toHaveBeenCalled();
  expect((input("Message:") as HTMLTextAreaElement).value).toBe("Hello.");
});

test("dismissing a failed submission's alert returns the focus to the field that submitted the form", async () => {
  renderInRouterContext(<ContactBody />);
  respondToSendMessage(new Response(null, { status: 502 }));
  compose();
  input("From:").focus();
  fireEvent.submit(input("From:").closest("form")!);
  await screen.findByRole("alertdialog");
  fireEvent.click(alertButton("OK"));

  expect(document.activeElement).toBe(input("From:"));
});

function startPendingSubmission() {
  let resolveRequest: (response: Response) => void = () => undefined;

  sendResponse = new Promise<Response>((resolve) => {
    resolveRequest = resolve;
  });

  renderInRouterContext(<ContactBody />);
  compose();
  fireEvent.click(button("Send"));

  return {
    resolveRequest: (response: Response) => resolveRequest(response),
  };
}

test("a pending submission covers the form and announces its progress", async () => {
  const { resolveRequest } = startPendingSubmission();

  await waitFor(() => expect(loadingIndicator()).not.toBeNull());

  expect(loadingIndicator()?.closest('[role="status"]')).not.toBeNull();
  expect(input("Message:").closest("[inert]")).not.toBeNull();
  expect((input("Message:") as HTMLTextAreaElement).disabled).toBe(false);
  expect(button("Send").hasAttribute("disabled")).toBe(true);

  await act(async () => {
    resolveRequest(new Response(null, { status: 204 }));
    await Promise.resolve();
  });

  expect(loadingIndicator()).toBeNull();
  expect(input("Message:").closest("[inert]")).toBeNull();
});

test("a message is sent with a token of its own", async () => {
  renderInRouterContext(<ContactBody />);
  compose();
  await submit();

  expect(requestTurnstileToken).toHaveBeenCalledTimes(2); // The first token is for the contact email address.
  expect(tokenHeaderOf(sendMessageCalls()[0]![1])).toBe(TOKEN);
});

test("a message is sent without a token when Turnstile does not provide one", async () => {
  requestTurnstileToken.mockResolvedValue(null);
  renderInRouterContext(<ContactBody />);
  compose();
  await submit();

  expect(tokenHeaderOf(sendMessageCalls()[0]![1])).toBeNull();
  expect(await screen.findByText("Message sent!")).toBeDefined();
});

test("a challenge that requires interaction opens an alert, and the message is sent once the challenge completes", async () => {
  const { complete } = await startInteractiveChallenge();

  expect(sendMessageCalls()).toHaveLength(0);

  await complete();

  expect(await screen.findByText("Message sent!")).toBeDefined();
  expect(screen.queryByRole("alertdialog", { name: /Verify you are human/ })).toBeNull();
  expect(tokenHeaderOf(sendMessageCalls()[0]![1])).toBe(TOKEN);
});

test("canceling a challenge does not send the message, and returns the focus to the button that submitted the form", async () => {
  await startInteractiveChallenge();
  fireEvent.click(alertButton("Cancel"));

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(document.activeElement).toBe(button("Send"));
  expect((input("Message:") as HTMLTextAreaElement).value).toBe("Hello.");
  expect(loadingIndicator()).toBeNull();

  await act(() => Promise.resolve()); // The challenge settles after it is canceled.

  expect(sendMessageCalls()).toHaveLength(0);
  expect(playSuccessSound).not.toHaveBeenCalled();
});

test("unmounting during a challenge does not send the message", async () => {
  const { unmount } = await startInteractiveChallenge();

  unmount();
  await act(() => Promise.resolve()); // The challenge settles after the form unmounts.

  expect(sendMessageCalls()).toHaveLength(0);
});

test("canceling during submission aborts the request and ignores its result", async () => {
  const { resolveRequest } = startPendingSubmission();

  await waitFor(() => expect(loadingIndicator()).not.toBeNull());

  fireEvent.click(button("Cancel"));
  fireEvent.click(alertButton("Discard"));

  const [, request] = sendMessageCalls()[0]!;

  expect(request?.signal?.aborted).toBe(true);

  await act(async () => {
    resolveRequest(new Response(null, { status: 204 }));
    await Promise.resolve();
  });

  expect(playSuccessSound).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(forceCloseWindow).toHaveBeenCalledOnce();
});

test("discarding an entered message shows a confirmation alert and preserves the message when canceled", () => {
  renderInRouterContext(<ContactBody />);
  compose();

  fireEvent.click(button("Discard"));

  expect(screen.getByText("Discard this message?")).toBeDefined();
  expect(playErrorSound).toHaveBeenCalledOnce();
  expect(forceCloseWindow).not.toHaveBeenCalled();

  fireEvent.click(alertButton("Cancel"));

  expect((input("Message:") as HTMLTextAreaElement).value).toBe("Hello.");
  expect(forceCloseWindow).not.toHaveBeenCalled();
});

test("confirming a discard closes the window", () => {
  renderInRouterContext(<ContactBody />);
  compose();
  fireEvent.click(button("Discard"));
  fireEvent.click(alertButton("Discard"));

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(forceCloseWindow).toHaveBeenCalledOnce();
});

test("discarding an empty message closes the window without showing a confirmation alert", () => {
  renderInRouterContext(<ContactBody />);
  fireEvent.click(button("Cancel"));

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(playErrorSound).not.toHaveBeenCalled();
  expect(forceCloseWindow).toHaveBeenCalledOnce();
});

test("the close guard allows an empty form to close and blocks a form with content", () => {
  renderInRouterContext(<ContactBody />);

  expect(closeGuardRef.current?.()).toBe(false);

  act(() => {
    fill("Message:", "Hello.");
  });

  expect(closeGuardRef.current?.()).toBe(true);
});

test("confirming a guarded close closes the window", () => {
  renderInRouterContext(<ContactBody />);
  compose();
  act(() => {
    closeGuardRef.current?.();
  });

  expect(forceCloseWindow).not.toHaveBeenCalled();

  fireEvent.click(alertButton("Discard"));

  expect(forceCloseWindow).toHaveBeenCalledOnce();
});
