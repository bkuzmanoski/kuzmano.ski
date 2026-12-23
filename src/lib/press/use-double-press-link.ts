import { useRef } from "react";

import { useTimer } from "../hooks/use-timer.ts";
import { isBrowserHandledClick, isFollowingLink } from "../link.ts";

import { isPointerClick, isRepeatClick, isSimulatedMouseDown } from "./press.ts";
import { DOUBLE_PRESS_INTERVAL_MS, useDoublePress } from "./use-double-press.ts";
import { useTrailingClick } from "./use-trailing-click.ts";

import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";

/**
 * Returns event handlers that open a link with `onOpen` on a double press instead of navigating on a single press.
 *
 * Also calls `onOpen` for a screen reader's activate action: immediately for non-pointer or simulated clicks (Safari,
 * Firefox, and Chrome), and after `DOUBLE_PRESS_INTERVAL_MS` for a tap on an already-focused link (VoiceOver on iOS,
 * which focuses a link when its cursor reaches it and dispatches a single tap).
 *
 * Modified and non-primary presses keep their default `click` behavior without calling `onOpen`, and prevent the
 * default action of `mousedown` so the link does not take the focus and handlers merged after these can detect them.
 * Clicks dispatched by `followLink` also keep their default behavior.
 *
 * `isPressOpenable` describes the latest press (e.g., `false` after a drag). When it returns `false`, pointer presses
 * do not call `onOpen` or navigate, whereas clicks without a press ignore it as they do not belong to that press.
 */
export function useDoublePressLink({
  isPressOpenable = () => true,
  onOpen,
}: {
  isPressOpenable?: () => boolean;
  onOpen: () => void;
}) {
  const openTimer = useTimer();
  const isSimulatedPressRef = useRef(false);
  const tapOnFocusedLink = useTrailingClick();
  const doublePressHandlers = useDoublePress({
    acceptsDoublePress: (event) => isPressOpenable() && !isBrowserHandledClick(event),
    onDoublePress: onOpen,
  });

  // Reads the focus before the link's other handlers can move it.
  function onPointerDownCapture(event: ReactPointerEvent) {
    openTimer.cancel();

    if (event.pointerType === "touch" && document.activeElement === event.currentTarget) {
      tapOnFocusedLink.recordPress();
    }
  }

  function onPointerUp(event: ReactPointerEvent) {
    doublePressHandlers.onPointerUp(event);
    tapOnFocusedLink.onPointerUp(event);
  }

  function onMouseDown(event: ReactMouseEvent) {
    isSimulatedPressRef.current = isSimulatedMouseDown(event);

    if (isBrowserHandledClick(event)) {
      event.preventDefault();
    }
  }

  function onClick(event: ReactMouseEvent<HTMLElement>) {
    if (isFollowingLink(event.currentTarget)) {
      return;
    }

    const isTapOnFocusedLink = tapOnFocusedLink.consume(event);

    if (!isPressOpenable() && isPointerClick(event)) {
      event.preventDefault();
      return;
    }

    const isBrowserHandled = isBrowserHandledClick(event);

    if (isRepeatClick(event) || !isBrowserHandled) {
      event.preventDefault();
    }

    if (isBrowserHandled) {
      return;
    }

    if (!isPointerClick(event) || isSimulatedPressRef.current) {
      onOpen();
    } else if (isTapOnFocusedLink) {
      // Waits so the second tap of a double tap does not land on what the first one opened.
      openTimer.start(onOpen, DOUBLE_PRESS_INTERVAL_MS);
    }
  }

  return { ...doublePressHandlers, onPointerDownCapture, onPointerUp, onMouseDown, onClick, onBlur: openTimer.cancel };
}
