import { useEffect, useRef, useState } from "react";

import { getSettings } from "../settings/settings.ts";

import { requestTurnstileToken } from "./request-token.ts";

import type { TurnstileAction } from "./token.ts";
import type { RefObject } from "react";

/**
 * Resolves with a Turnstile token, or `null` when Turnstile does not provide one. With `isSilent`, a challenge that
 * requires interaction resolves with `null` instead of asking the user.
 */
export type RequestToken = (options: { signal: AbortSignal; isSilent?: boolean }) => Promise<string | null>;

export interface Turnstile {
  /** Ref for the element that contains the widget, which must stay rendered (see `TokenRequest`). */
  widgetContainerRef: RefObject<HTMLDivElement | null>;
  isInteractionRequired: boolean;
  requestToken: RequestToken;
}

export function useTurnstile({ siteKey, action }: { siteKey: string; action: TurnstileAction }): Turnstile {
  const widgetContainerRef = useRef<HTMLDivElement>(null);
  const unmountControllerRef = useRef<AbortController | null>(null);
  const [isInteractionRequired, setIsInteractionRequired] = useState(false);

  // Settles a pending request when the component unmounts, as its widget is removed from the document before Turnstile
  // reports a result.
  useEffect(() => {
    const unmountController = new AbortController();

    unmountControllerRef.current = unmountController;

    return () => unmountController.abort();
  }, []);

  const requestToken: RequestToken = async ({ signal, isSilent = false }) => {
    const container = widgetContainerRef.current;
    const unmountController = unmountControllerRef.current;

    if (!container || !unmountController) {
      return null;
    }

    const { appearance } = getSettings();

    return requestTurnstileToken({
      container,
      siteKey,
      action,
      theme: appearance === "system" ? "auto" : appearance,
      signal: AbortSignal.any([signal, unmountController.signal]),
      onInteractionChange: isSilent ? undefined : setIsInteractionRequired,
    });
  };

  return { widgetContainerRef, isInteractionRequired, requestToken };
}
