import { render } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { useTurnstile } from "./use-turnstile.ts";

import type { TokenRequest } from "./request-token.ts";
import type { Turnstile } from "./use-turnstile.ts";

const requestTurnstileToken = vi.hoisted(() => vi.fn<(request: TokenRequest) => Promise<string | null>>());
const settings = vi.hoisted(() => ({ appearance: "system" }));

vi.mock("../settings/settings.ts", () => ({ getSettings: () => settings }));
vi.mock("./request-token.ts", () => ({ requestTurnstileToken }));

beforeEach(() => {
  requestTurnstileToken.mockReset();
  requestTurnstileToken.mockResolvedValue("token");
  settings.appearance = "system";
});

function renderTurnstile() {
  let turnstile!: Turnstile;

  function Harness() {
    turnstile = useTurnstile({ siteKey: "site-key", action: "contact" });
    return <div ref={turnstile.widgetContainerRef} />;
  }

  const { unmount } = render(<Harness />);

  return {
    unmount,
    requestToken: (options: Partial<Parameters<Turnstile["requestToken"]>[0]> = {}) =>
      turnstile.requestToken({ signal: new AbortController().signal, ...options }),
  };
}

const lastRequest = () => requestTurnstileToken.mock.lastCall![0];

describe("useTurnstile", () => {
  test.each([
    ["system", "auto"],
    ["light", "light"],
    ["dark", "dark"],
  ] as const)("an appearance of `%s` requests a widget with the `%s` theme", async (appearance, theme) => {
    settings.appearance = appearance;
    await renderTurnstile().requestToken();

    expect(lastRequest().theme).toBe(theme);
  });

  test("a silent request does not ask the user to interact", async () => {
    const { requestToken } = renderTurnstile();

    await requestToken();

    expect(lastRequest().onInteractionChange).toBeDefined();

    await requestToken({ isSilent: true });

    expect(lastRequest().onInteractionChange).toBeUndefined();
  });

  test("aborting the caller's signal aborts the request", async () => {
    const controller = new AbortController();

    await renderTurnstile().requestToken({ signal: controller.signal });

    expect(lastRequest().signal.aborted).toBe(false);

    controller.abort();

    expect(lastRequest().signal.aborted).toBe(true);
  });

  test("unmounting aborts the request", async () => {
    const { requestToken, unmount } = renderTurnstile();

    await requestToken();

    expect(lastRequest().signal.aborted).toBe(false);

    unmount();

    expect(lastRequest().signal.aborted).toBe(true);
  });

  test("a request after unmounting resolves with `null`, without starting a challenge", async () => {
    const { requestToken, unmount } = renderTurnstile();

    unmount();

    await expect(requestToken()).resolves.toBeNull();
    expect(requestTurnstileToken).not.toHaveBeenCalled();
  });
});
