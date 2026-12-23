import { useEffect, useRef, useState } from "react";

import { playSuccessSound } from "../audio/sounds.ts";
import { firstMessage } from "../forms/client.ts";

import { joinWaitlist } from "./client.ts";

import type { RequestToken } from "../turnstile/use-turnstile.ts";
import type { WaitlistFields } from "./membership.ts";

export const JOIN_FAILED_MESSAGE = "You couldn’t be added to the list.";

type JoinState = "idle" | "joining" | "joined";

export interface WaitlistJoin {
  state: JoinState;
  join: (fields: WaitlistFields) => Promise<void>;
  cancel: () => void;
}

export function useJoinWaitlist({
  list,
  source,
  requestToken,
  onFailure,
}: {
  list: string;
  source: string;
  requestToken: RequestToken;
  onFailure: (message: string) => void;
}): WaitlistJoin {
  const [state, setState] = useState<JoinState>("idle");
  const joinAttemptRef = useRef<AbortController | null>(null);

  useEffect(() => () => joinAttemptRef.current?.abort(), []);

  async function join({ emailAddress }: WaitlistFields) {
    const joinController = new AbortController();
    const isAborted = () => joinController.signal.aborted;

    joinAttemptRef.current = joinController;

    setState("joining");

    const turnstileToken = await requestToken({ signal: joinController.signal });

    if (isAborted()) {
      return;
    }

    const joinResult = await joinWaitlist(
      { emailAddress, list: list.trim().length > 0 ? list : source, source },
      turnstileToken,
      joinController.signal,
    );

    if (isAborted()) {
      return;
    }

    joinAttemptRef.current = null;

    if (joinResult.status === "joined") {
      playSuccessSound();
      setState("joined");

      return;
    }

    setState("idle");
    onFailure(
      joinResult.status === "invalid" ? firstMessage(joinResult.errors, JOIN_FAILED_MESSAGE) : joinResult.message,
    );
  }

  function cancel() {
    joinAttemptRef.current?.abort();
    joinAttemptRef.current = null;
    setState("idle");
  }

  return { state, join, cancel };
}
