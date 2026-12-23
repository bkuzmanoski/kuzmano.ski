const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_TIMEOUT_MS = 10_000;

export interface TurnstileWidgetOptions {
  sitekey: string;
  action: string;
  appearance: "interaction-only";
  theme: "auto" | "light" | "dark";
  size: "normal" | "compact";
  retry: "never";
  "response-field": boolean;
  callback: (token: string) => void;
  /** Returning `true` stops Turnstile from logging the error. */
  "error-callback": () => boolean;
  "unsupported-callback": () => void;
  "before-interactive-callback": () => void;
  "after-interactive-callback": () => void;
}

export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileWidgetOptions) => string | null | undefined;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptLoad: Promise<TurnstileApi | null> | null = null;

function addScript(): Promise<TurnstileApi | null> {
  return new Promise((resolve) => {
    const script = document.createElement("script");

    const settle = () => {
      clearTimeout(timeoutId);

      // A timed-out script can still load or fail later, when `scriptLoad` may belong to a newer attempt.
      script.removeEventListener("load", settle);
      script.removeEventListener("error", settle);

      if (!window.turnstile) {
        script.remove();
        scriptLoad = null;
      }

      resolve(window.turnstile ?? null);
    };

    const timeoutId = setTimeout(settle, SCRIPT_TIMEOUT_MS); // A firewall that drops packets fires neither event.

    script.src = SCRIPT_URL;
    script.async = true;
    script.addEventListener("load", settle);
    script.addEventListener("error", settle);
    document.head.append(script);
  });
}

/** Loads Turnstile's script once per page. Resolves with `null` when it cannot be loaded (e.g., a content blocker). */
export function loadTurnstile(): Promise<TurnstileApi | null> {
  return (scriptLoad ??= addScript());
}
