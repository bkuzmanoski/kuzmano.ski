import { loadTurnstile } from "./script.ts";

import type { TurnstileWidgetOptions } from "./script.ts";
import type { TurnstileAction } from "./token.ts";

const CHALLENGE_TIMEOUT_MS = 15_000;
const NORMAL_WIDGET_WIDTH_PX = 300;

export interface TokenRequest {
  /** Must be rendered while the challenge runs, as Turnstile asks some browsers to interact inside `display: none`. */
  container: HTMLElement;
  siteKey: string;
  action: TurnstileAction;
  theme: TurnstileWidgetOptions["theme"];
  signal: AbortSignal;
  /**
   * Called with `true` when the user must interact with the widget in `container`, and with `false` when the request
   * settles. Without it, a challenge that requires interaction resolves with `null`.
   */
  onInteractionChange?: (isInteractionRequired: boolean) => void;
}

/**
 * Runs a Turnstile challenge and resolves with its token, which the server can check once within five minutes.
 *
 * Resolves with `null` when Turnstile is blocked, fails, or takes longer than the timeout (which does not run while the
 * user interacts), and when `signal` is aborted.
 */
export async function requestTurnstileToken({
  container,
  siteKey,
  action,
  theme,
  signal,
  onInteractionChange,
}: TokenRequest): Promise<string | null> {
  const turnstile = signal.aborted ? null : await loadTurnstile();

  if (!turnstile || signal.aborted) {
    return null;
  }

  return new Promise((resolve) => {
    const widgetElement = document.createElement("div");

    let widgetId: string | null | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let isSettled = false;

    const removeWidget = () => {
      if (widgetId) {
        turnstile.remove(widgetId);
      }

      widgetElement.remove();
    };

    const settle = (token: string | null) => {
      if (isSettled) {
        return;
      }

      isSettled = true;
      clearTimeout(timeoutId);
      signal.removeEventListener("abort", onAbort);
      queueMicrotask(removeWidget); // A callback can run during `render`, before the widget has an ID to remove it by.
      onInteractionChange?.(false);
      resolve(token);
    };

    const onAbort = () => settle(null);

    const startTimeout = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => settle(null), CHALLENGE_TIMEOUT_MS);
    };

    signal.addEventListener("abort", onAbort);
    container.append(widgetElement);
    startTimeout();

    try {
      widgetId = turnstile.render(widgetElement, {
        sitekey: siteKey,
        action,
        appearance: "interaction-only",
        theme,
        size: container.clientWidth >= NORMAL_WIDGET_WIDTH_PX ? "normal" : "compact",
        retry: "never",
        "response-field": false,
        callback: settle,
        "error-callback": () => {
          settle(null);
          return true;
        },
        "unsupported-callback": () => settle(null),
        "before-interactive-callback": () => {
          if (!onInteractionChange) {
            settle(null);
            return;
          }

          clearTimeout(timeoutId);
          onInteractionChange(true);
        },
        "after-interactive-callback": () => {
          if (!isSettled) {
            startTimeout();
          }
        },
      });

      if (!widgetId) {
        settle(null);
      }
    } catch {
      settle(null);
    }
  });
}
