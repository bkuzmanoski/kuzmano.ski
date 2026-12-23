import { useEffect, useRef, useState } from "react";

import { firstMessage } from "../forms/client.ts";

import { SEND_FAILED_MESSAGE, sendMessage } from "./client.ts";

import type { RequestToken } from "../turnstile/use-turnstile.ts";
import type { ContactFields } from "./message.ts";

export interface SendFailure {
  message: string;
  /** `true` when the server could not send the message. */
  suggestDirectEmail: boolean;
}

export interface MessageSend {
  isSending: boolean;
  send: (fields: ContactFields) => Promise<void>;
  cancel: () => void;
}

export function useSendMessage({
  requestToken,
  onSent,
  onFailure,
}: {
  requestToken: RequestToken;
  onSent: () => void;
  onFailure: (failure: SendFailure) => void;
}): MessageSend {
  const [isSending, setIsSending] = useState(false);
  const sendAttemptRef = useRef<AbortController | null>(null);

  useEffect(() => () => sendAttemptRef.current?.abort(), []);

  async function send(fields: ContactFields) {
    const sendController = new AbortController();
    const isAborted = () => sendController.signal.aborted;

    sendAttemptRef.current = sendController;
    setIsSending(true);

    const turnstileToken = await requestToken({ signal: sendController.signal });

    if (isAborted()) {
      return;
    }

    const sendResult = await sendMessage(fields, turnstileToken, sendController.signal);

    if (isAborted()) {
      return;
    }

    sendAttemptRef.current = null;
    setIsSending(false);

    if (sendResult.status === "sent") {
      onSent();
      return;
    }

    onFailure(
      sendResult.status === "invalid"
        ? { message: firstMessage(sendResult.errors, SEND_FAILED_MESSAGE), suggestDirectEmail: false }
        : { message: sendResult.message, suggestDirectEmail: true },
    );
  }

  function cancel() {
    sendAttemptRef.current?.abort();
    sendAttemptRef.current = null;
    setIsSending(false);
  }

  return { isSending, send, cancel };
}
