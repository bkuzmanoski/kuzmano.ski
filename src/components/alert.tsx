import { useId, useLayoutEffect, useRef } from "react";

import { playErrorSound, playSuccessSound } from "#/lib/audio/sounds.ts";
import { cx } from "#/lib/class-names.ts";
import { focusWithTabIndexUntilBlur } from "#/lib/focus.ts";
import { clientPositionOf, containsPoint } from "#/lib/geometry.ts";

import styles from "./alert.module.css";
import { Button } from "./button.tsx";

import type { PointerEvent as ReactPointerEvent, Ref, RefObject } from "react";

const CHAR_INFORMATION_ICON = "💁";
const CHAR_ERROR_ICON = "⯃";

export interface AlertAction {
  label: string;
  onAction: (() => void) | string;
}

function isPressOutside(event: ReactPointerEvent<HTMLDialogElement>) {
  return !containsPoint(event.currentTarget.getBoundingClientRect(), clientPositionOf(event));
}

function runAction({ onAction }: AlertAction) {
  if (typeof onAction === "string") {
    location.href = onAction;
  } else {
    onAction();
  }
}

function ActionButton({ action, autoFocus, ref }: { action: AlertAction; autoFocus: boolean; ref?: Ref<never> }) {
  return typeof action.onAction === "string" ? (
    <Button ref={ref} autoFocus={autoFocus} href={action.onAction}>
      {action.label}
    </Button>
  ) : (
    <Button ref={ref} autoFocus={autoFocus} onClick={action.onAction}>
      {action.label}
    </Button>
  );
}

/**
 * A modal or page-level alert.
 *
 * Modal alerts are controlled with `open`; page-level alerts are always present so they remain available in prerendered
 * HTML. `showModal` provides the browser's modal behavior.
 */
export function Alert(
  props: ({ modal?: true; open: boolean } | { modal: false; open?: never }) & {
    variant?: "information" | "error";
    sound?: "error" | "success" | "none";
    label?: string;
    message: string;
    /**
     * Receives an element for a third-party widget. The alert then stays rendered while closed, transparent and inert,
     * so the widget can load and run before the alert opens, and the message gets the focus when it does.
     */
    widgetContainerRef?: RefObject<HTMLDivElement | null>;
    primaryAction: AlertAction;
    secondaryAction?: AlertAction;
  },
) {
  const messageId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const primaryActionRef = useRef<HTMLElement>(null);

  const { variant, sound = "error", label, message, widgetContainerRef, primaryAction, secondaryAction } = props;
  const modal = props.modal !== false;
  const open = props.modal === false || props.open;
  const hasWidgetContainer = widgetContainerRef !== undefined;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !modal) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();

      // `showModal()` may focus the dialog itself. Focusing the message lets the Tab key move into the widget next.
      // Focusing the widget's element instead would make TalkBack present the widget as a single item, whose controls
      // the user cannot reach.
      if (hasWidgetContainer && messageRef.current) {
        focusWithTabIndexUntilBlur(messageRef.current);
      } else {
        primaryActionRef.current?.focus();
      }

      if (sound !== "none") {
        (sound === "success" ? playSuccessSound : playErrorSound)();
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [modal, open, sound, hasWidgetContainer]);

  return (
    <dialog
      ref={dialogRef}
      open={modal ? undefined : open}
      role="alertdialog"
      className={cx(styles.alert, hasWidgetContainer && styles.renderedWhileClosed)}
      inert={hasWidgetContainer && !open}
      aria-label={label}
      aria-labelledby={label === undefined ? messageId : undefined}
      aria-describedby={label === undefined ? undefined : messageId}
      onPointerDown={(event) => {
        if (isPressOutside(event)) {
          playErrorSound();
        }
      }}
      onCancel={(event) => {
        event.preventDefault(); // Prevent the browser from closing it; the owner controls `open`.
        runAction(secondaryAction ?? primaryAction);
      }}
    >
      {/* Stays rendered beside a widget's element, which would otherwise be wider while the alert is closed. */}
      {(open || hasWidgetContainer) && (
        <span className={cx(styles.icon, variant === "information" ? styles.information : styles.error)} aria-hidden>
          {variant === "information" ? CHAR_INFORMATION_ICON : CHAR_ERROR_ICON}
        </span>
      )}
      {open && (
        <p ref={messageRef} id={messageId} className={styles.message}>
          {message}
        </p>
      )}
      {hasWidgetContainer && <div ref={widgetContainerRef} className={styles.widgetContainer} />}
      {open && (
        <div className={styles.actions}>
          {secondaryAction && <ActionButton action={secondaryAction} autoFocus={false} />}
          <ActionButton action={primaryAction} autoFocus={!modal} ref={primaryActionRef as Ref<never>} />
        </div>
      )}
    </dialog>
  );
}
