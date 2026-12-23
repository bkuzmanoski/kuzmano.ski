import { beforeEach, describe, expect, test, vi } from "vitest";

import { requestTurnstileToken } from "./request-token.ts";

import type { TokenRequest } from "./request-token.ts";
import type { TurnstileApi, TurnstileWidgetOptions } from "./script.ts";

const loadTurnstile = vi.hoisted(() => vi.fn<() => Promise<TurnstileApi | null>>());

vi.mock("./script.ts", () => ({ loadTurnstile }));

const WIDGET_ID = "widget";

const renderWidget = vi.fn<TurnstileApi["render"]>();
const removeWidget = vi.fn<TurnstileApi["remove"]>();
const onInteractionChange = vi.fn<(isInteractionRequired: boolean) => void>();

let container: HTMLElement;

beforeEach(() => {
  renderWidget.mockReset();
  renderWidget.mockReturnValue(WIDGET_ID);
  removeWidget.mockReset();
  onInteractionChange.mockReset();
  loadTurnstile.mockReset();
  loadTurnstile.mockResolvedValue({ render: renderWidget, remove: removeWidget });
  container = document.createElement("div");
  vi.useFakeTimers();

  return () => vi.useRealTimers();
});

const TOKEN = "token";

async function startRequest(overrides: Partial<TokenRequest> = {}) {
  const token = requestTurnstileToken({
    container,
    siteKey: "site-key",
    action: "contact",
    theme: "auto",
    signal: new AbortController().signal,
    onInteractionChange,
    ...overrides,
  });

  await vi.advanceTimersByTimeAsync(0);

  return {
    token,
    get options(): TurnstileWidgetOptions {
      return renderWidget.mock.calls[0]![1];
    },
  };
}

describe("requestTurnstileToken", () => {
  test("resolves with the challenge's token, and removes the widget", async () => {
    const { token, options } = await startRequest();

    expect(container.childElementCount).toBe(1);

    options.callback(TOKEN);

    await expect(token).resolves.toBe(TOKEN);
    expect(removeWidget).toHaveBeenCalledWith(WIDGET_ID);
    expect(container.childElementCount).toBe(0);
  });

  test("resolves with `null` when the script cannot be loaded", async () => {
    loadTurnstile.mockResolvedValue(null);
    const { token } = await startRequest();

    await expect(token).resolves.toBeNull();
    expect(renderWidget).not.toHaveBeenCalled();
  });

  test.each([
    ["the challenge fails", (options: TurnstileWidgetOptions) => options["error-callback"]()],
    ["the browser is not supported", (options: TurnstileWidgetOptions) => options["unsupported-callback"]()],
    ["the challenge does not finish in time", () => vi.advanceTimersByTime(15_000)],
  ])("resolves with `null` when %s", async (_label, end) => {
    const { token, options } = await startRequest();

    end(options);

    await expect(token).resolves.toBeNull();
    expect(removeWidget).toHaveBeenCalledWith(WIDGET_ID);
  });

  test("resolves with `null` when Turnstile does not create a widget", async () => {
    renderWidget.mockReturnValue(undefined);

    const { token } = await startRequest();

    await expect(token).resolves.toBeNull();
    expect(container.childElementCount).toBe(0);
  });

  test("resolves with `null` when Turnstile throws", async () => {
    renderWidget.mockImplementation(() => {
      throw new Error("Invalid parameter.");
    });

    const { token } = await startRequest();

    await expect(token).resolves.toBeNull();
    expect(container.childElementCount).toBe(0);
  });

  test("resolves with `null` for a signal that is already aborted, without loading the script", async () => {
    const { token } = await startRequest({ signal: AbortSignal.abort() });

    await expect(token).resolves.toBeNull();
    expect(loadTurnstile).not.toHaveBeenCalled();
  });

  test("resolves with `null` and removes the widget when the signal is aborted", async () => {
    const controller = new AbortController();
    const { token } = await startRequest({ signal: controller.signal });

    controller.abort();

    await expect(token).resolves.toBeNull();
    expect(removeWidget).toHaveBeenCalledWith(WIDGET_ID);
  });

  test("does not time out while the user interacts, and reports when the interaction starts and ends", async () => {
    const { token, options } = await startRequest();

    options["before-interactive-callback"]();

    expect(onInteractionChange).toHaveBeenLastCalledWith(true);

    vi.advanceTimersByTime(10 * 60_000);
    options.callback(TOKEN);

    await expect(token).resolves.toBe(TOKEN);
    expect(onInteractionChange).toHaveBeenLastCalledWith(false);
  });

  test("times out when the challenge does not finish after the interaction", async () => {
    const { token, options } = await startRequest();

    options["before-interactive-callback"]();
    options["after-interactive-callback"]();
    vi.advanceTimersByTime(15_000);

    await expect(token).resolves.toBeNull();
  });

  test("resolves with `null` for a challenge that requires interaction when there is no `onInteractionChange`", async () => {
    const { token, options } = await startRequest({ onInteractionChange: undefined });

    options["before-interactive-callback"]();

    await expect(token).resolves.toBeNull();
  });

  test.each([
    ["normal", 300],
    ["compact", 299],
  ])("renders the `%s` widget in a container %ipx wide", async (size, width) => {
    vi.spyOn(container, "clientWidth", "get").mockReturnValue(width);

    const { options } = await startRequest();

    expect(options.size).toBe(size);
  });
});
