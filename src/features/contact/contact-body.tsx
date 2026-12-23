import { useEffect, useId, useRef, useState } from "react";

import { Alert } from "#/components/alert.tsx";
import { Button } from "#/components/button.tsx";
import { CopyButton } from "#/components/copy-button.tsx";
import { InputField, StaticField } from "#/components/input-field.tsx";
import { LoadingIndicator } from "#/components/loading-indicator.tsx";
import { Scrollbar } from "#/components/scrollbar.tsx";
import { TextArea, TextInput } from "#/components/text-input.tsx";
import { PRIVACY_ROUTE } from "#/config/navigation.ts";
import { AUTHOR_NAME, DOCUMENT_LANGUAGE, SITE_LOCALE } from "#/config/site.ts";
import { ContentLink } from "#/features/content/content-link.tsx";
import { useInputScrollSound } from "#/lib/audio/use-input-scroll-sound.ts";
import { cx } from "#/lib/class-names.ts";
import {
  CHARACTER_COUNT_VISIBLE_FROM,
  characterCountDescription,
  characterCountStatus,
} from "#/lib/contact/character-count.ts";
import { SEND_FAILED_MESSAGE } from "#/lib/contact/client.ts";
import { CONTACT_SCHEMA, EMPTY_MESSAGE, MESSAGE_MAX_LENGTH } from "#/lib/contact/message.ts";
import { NO_ALERT, alertFor } from "#/lib/contact/prompt.ts";
import type { Prompt } from "#/lib/contact/prompt.ts";
import { useContactEmailAddress } from "#/lib/contact/use-contact-email-address.ts";
import { useSendMessage } from "#/lib/contact/use-send-message.ts";
import { focusAfterClosingAlert } from "#/lib/focus.ts";
import { useForm } from "#/lib/forms/use-form.ts";
import { useInputField } from "#/lib/forms/use-input-field.ts";
import { INITIAL_FOCUS_PROPS } from "#/lib/hooks/use-restorable-focus.ts";
import { useScrollMetrics } from "#/lib/hooks/use-scroll-metrics.ts";
import { useLocale } from "#/lib/locale/use-locale.ts";
import { mergeHandlers } from "#/lib/merge-handlers.ts";
import { useCloseGuard, useCloseWindow } from "#/lib/window-manager/use-close-window.ts";
import { useSiteTurnstile } from "#/site/turnstile.ts";

import styles from "./contact-body.module.css";

export const SENDING_MESSAGE = "Sending message…";

// Formats character counts in the document language rather than the browser locale so they match the surrounding
// English screen reader text.
const SCREEN_READER_NUMBER_FORMAT = new Intl.NumberFormat(DOCUMENT_LANGUAGE);

export function ContactBody() {
  const form = useForm({ initialValues: EMPTY_MESSAGE, schema: CONTACT_SCHEMA });
  const turnstile = useSiteTurnstile("contact");
  const contactEmailAddress = useContactEmailAddress(turnstile.requestToken);
  const characterCountId = useId();
  const characterCount = MESSAGE_MAX_LENGTH - form.values.message.length;
  const isCharacterCountVisible = characterCount <= CHARACTER_COUNT_VISIBLE_FROM;
  const fromField = useInputField(form.visibleErrors.from);
  const messageField = useInputField(form.visibleErrors.message, {
    describedBy: isCharacterCountVisible ? characterCountId : undefined,
  });
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const fromFieldRef = useRef<HTMLInputElement>(null);
  const messageFieldRef = useRef<HTMLTextAreaElement>(null);
  const { metrics: messageMetrics, measure: measureMessage } = useScrollMetrics(messageFieldRef);
  const messageFieldScrollSound = useInputScrollSound<HTMLTextAreaElement>();
  const elementFocusedAtSendRef = useRef<HTMLElement | null>(null);

  const visibleNumberFormat = new Intl.NumberFormat(useLocale(SITE_LOCALE));

  const messageSend = useSendMessage({
    requestToken: turnstile.requestToken,
    onSent: () => {
      form.reset();
      setPrompt({ kind: "sent" });
    },
    onFailure: (failure) => setPrompt({ kind: "failed", ...failure }),
  });

  const { isSending } = messageSend;

  const hasUnsavedInput = form.isDirty;
  const promptAlert = prompt ? alertFor(prompt, contactEmailAddress) : NO_ALERT;

  const closeWindow = useCloseWindow();
  const forceCloseWindow = useCloseGuard(() => {
    if (!hasUnsavedInput && !isSending) {
      return false;
    }

    setPrompt({ kind: "discard" });

    return true;
  });

  // A textarea does not contain child boxes for the metrics' resize observer to watch, so its scroll height is
  // remeasured whenever the value it renders changes.
  useEffect(measureMessage, [form.values.message, measureMessage]);

  async function send() {
    const invalidFields = form.revealErrors();

    if (invalidFields) {
      const firstInvalidField = invalidFields.from ? "from" : "message";

      setPrompt({
        kind: "incomplete",
        message: invalidFields[firstInvalidField] ?? SEND_FAILED_MESSAGE,
        field: firstInvalidField,
      });

      return;
    }

    elementFocusedAtSendRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    await messageSend.send(form.values);
  }

  function closePrompt() {
    const invalidField = prompt?.kind === "incomplete" ? prompt.field : null;
    const fieldRef = invalidField === "from" ? fromFieldRef : messageFieldRef;

    focusAfterClosingAlert(
      () => setPrompt(null),
      invalidField ? fieldRef.current : prompt?.kind === "failed" ? elementFocusedAtSendRef.current : null,
    );
  }

  function confirmDiscard() {
    messageSend.cancel();
    setPrompt(null);
    forceCloseWindow();
  }

  function confirmSent() {
    setPrompt(null);
    closeWindow?.();
  }

  function confirmPrompt() {
    switch (prompt?.kind) {
      case "discard":
        return confirmDiscard();

      case "sent":
        return confirmSent();

      default:
        return closePrompt();
    }
  }

  return (
    <>
      <form
        className={styles.contactBody}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <div className={styles.fields} inert={isSending}>
          <div className={styles.header}>
            <StaticField label="To:" value={contactEmailAddress ?? AUTHOR_NAME}>
              <CopyButton value={contactEmailAddress} entity="email address" />
            </StaticField>
            <InputField label="From:" binding={fromField}>
              <TextInput
                {...fromField.control}
                {...form.handlers.from}
                {...INITIAL_FOCUS_PROPS}
                ref={fromFieldRef}
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                spellCheck={false}
                type="email"
                required
                value={form.values.from}
              />
            </InputField>
          </div>
          <InputField label="Message:" binding={messageField} className={styles.message} labelHidden>
            <TextArea
              ref={messageFieldRef}
              placeholder="Write a message…"
              required
              value={form.values.message}
              {...messageField.control}
              {...form.handlers.message}
              {...mergeHandlers({ onScroll: measureMessage }, messageFieldScrollSound)}
            />
            <Scrollbar viewportRef={messageFieldRef} viewportId={messageField.control.id} metrics={messageMetrics} />
          </InputField>
        </div>
        <div className={styles.actions}>
          {isCharacterCountVisible ? (
            <span id={characterCountId} className={cx(styles.characterCount, characterCount < 0 && styles.overLimit)}>
              <span aria-hidden>{visibleNumberFormat.format(characterCount)}</span>
              <span className={styles.hidden}>
                {characterCountDescription(characterCount, SCREEN_READER_NUMBER_FORMAT)}
              </span>
            </span>
          ) : (
            <ContentLink href={PRIVACY_ROUTE} className={styles.privacyLink}>
              Privacy
            </ContentLink>
          )}
          <span className={styles.hidden} role="status">
            {characterCountStatus(characterCount, SCREEN_READER_NUMBER_FORMAT)}
          </span>
          <Button onClick={() => closeWindow?.()}>{!hasUnsavedInput || isSending ? "Cancel" : "Discard"}</Button>
          <Button type="submit" disabled={isSending}>
            Send
          </Button>
        </div>
        <div className={cx(styles.scrim, isSending && styles.sending)} role="status">
          {isSending && <LoadingIndicator label={SENDING_MESSAGE} />}
        </div>
      </form>
      <Alert
        variant={promptAlert.variant}
        sound={promptAlert.sound}
        message={promptAlert.message}
        open={prompt !== null}
        primaryAction={{
          label: promptAlert.primaryLabel,
          onAction: confirmPrompt,
        }}
        secondaryAction={
          promptAlert.secondaryLabel ? { label: promptAlert.secondaryLabel, onAction: closePrompt } : undefined
        }
      />
      <Alert
        variant="information"
        message="Verify you are human to send your message."
        open={turnstile.isInteractionRequired && prompt === null}
        widgetContainerRef={turnstile.widgetContainerRef}
        primaryAction={{
          label: "Cancel",
          onAction: () => focusAfterClosingAlert(messageSend.cancel, elementFocusedAtSendRef.current),
        }}
      />
    </>
  );
}
