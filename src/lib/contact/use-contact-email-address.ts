import { useEffect, useEffectEvent, useState } from "react";

import { readContactEmailAddress } from "./client.ts";

import type { RequestToken } from "../turnstile/use-turnstile.ts";

/**
 * Returns the published contact email address, or `null` until loaded.
 *
 * Fetches after mount so the address is omitted from prerendered HTML, then serves subsequent reads from the session
 * cache.
 */
export function useContactEmailAddress(requestToken: RequestToken): string | null {
  const [emailAddress, setEmailAddress] = useState<string | null>(null);
  const readEmailAddress = useEffectEvent((signal: AbortSignal) => readContactEmailAddress(requestToken, signal));

  useEffect(() => {
    const controller = new AbortController();

    void readEmailAddress(controller.signal).then((resolvedEmailAddress) => {
      if (!controller.signal.aborted) {
        setEmailAddress(resolvedEmailAddress);
      }
    });

    return () => controller.abort();
  }, []);

  return emailAddress;
}
