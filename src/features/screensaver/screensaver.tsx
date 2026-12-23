import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { SCREENSAVER_IDLE_DELAY_MS } from "#/config/desktop.ts";
import { playKeyPressSounds } from "#/lib/audio/key-press-sounds.ts";
import { loadKeySounds } from "#/lib/audio/sounds.ts";
import { cx } from "#/lib/class-names.ts";
import { focusWithTabIndexUntilBlur } from "#/lib/focus.ts";
import { useEventListeners } from "#/lib/hooks/use-event-listeners.ts";
import { useIdleTimeout } from "#/lib/hooks/use-idle-timeout.ts";
import { usePrefersReducedMotion } from "#/lib/hooks/use-prefers-reduced-motion.ts";
import { isBrowserShortcut } from "#/lib/keys.ts";
import { mergeHandlers } from "#/lib/merge-handlers.ts";
import { usePressSound } from "#/lib/press/use-press-sound.ts";
import { FADE_IN_DURATION_MS, sleepOnIdle, useSleepState, wake } from "#/lib/screensaver/lifecycle.ts";
import { useIsStartupSequenceComplete } from "#/lib/startup-sequence/lifecycle.ts";
import type { StyleWithVars } from "#/lib/style.ts";

import { createFlockFlight, startFlockAnimation } from "./flock-animation.ts";
import { SPRITE_SIZE_PX } from "./flock.ts";
import styles from "./screensaver.module.css";

import type { PointerEvent } from "react";

const SCREENSAVER_STYLE: StyleWithVars = {
  "--screensaver-fade-in-ms": `${FADE_IN_DURATION_MS}ms`,
  "--screensaver-sprite-size": `${SPRITE_SIZE_PX}px`,
};

function wakeOnPointerMove(event: PointerEvent<HTMLDivElement>) {
  if (event.buttons === 0) {
    wake();
  }
}

function interceptKeyEvent(event: KeyboardEvent) {
  event.stopPropagation();

  if (!isBrowserShortcut(event)) {
    event.preventDefault();
  }
}

function wakeOnKeyDown(event: KeyboardEvent) {
  if (!event.repeat) {
    playKeyPressSounds(event, { onRelease: interceptKeyEvent });
  }

  wake();
}

function Flock() {
  const [flight] = useState(createFlockFlight);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => startFlockAnimation(flight, canvasRef.current!), [flight]);

  return <canvas ref={canvasRef} className={styles.flock} aria-hidden />;
}

// Focuses the returned ref's element when `isActive` becomes `true`, then returns the focus to the element that
// previously held it when `isActive` becomes `false`.
//
// The layout effect reads the focused element before the browser blurs it for being in the inert desktop, and returns
// the focus after React removes the desktop's `inert` attribute.
function useFocusWhileActive(isActive: boolean) {
  const targetRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<{ element: HTMLElement; isFocusVisible: boolean } | null>(null);

  useLayoutEffect(() => {
    if (isActive) {
      const { activeElement } = document;

      // Strict Mode runs the effect twice on mount, and the wake button already has the focus the second time.
      if (activeElement === targetRef.current) {
        return;
      }

      previousFocusRef.current =
        activeElement instanceof HTMLElement && activeElement !== document.body
          ? { element: activeElement, isFocusVisible: activeElement.matches(":focus-visible") }
          : null;

      targetRef.current?.focus({ preventScroll: true });
    } else if (previousFocusRef.current) {
      const { element, isFocusVisible } = previousFocusRef.current;
      const focusOptions = { preventScroll: true, focusVisible: isFocusVisible };

      previousFocusRef.current = null;
      element.focus(focusOptions);

      if (document.activeElement !== element) {
        focusWithTabIndexUntilBlur(element, focusOptions); // The element was focusable only until the wake button took the focus (e.g., the content that the skip link focuses).
      }
    }
  }, [isActive]);

  return targetRef;
}

export function Screensaver() {
  const sleepState = useSleepState();
  const isStartupSequenceComplete = useIsStartupSequenceComplete();
  const prefersReducedMotion = usePrefersReducedMotion();
  const pressSoundHandlers = usePressSound({ defersTouchPressSound: true }); // A touch dismisses the screensaver at its `click`, so its sound waits for it.

  const isActive = sleepState !== "awake";

  const wakeButtonRef = useFocusWhileActive(isActive);

  const isIdleSleepEnabled = isStartupSequenceComplete && !prefersReducedMotion && sleepState === "awake";
  const isDismissible = sleepState === "asleep";
  const dismissHandlers = isDismissible
    ? mergeHandlers(pressSoundHandlers, { onClick: wake, onPointerMove: wakeOnPointerMove })
    : undefined;

  useIdleTimeout(SCREENSAVER_IDLE_DELAY_MS, isIdleSleepEnabled, sleepOnIdle);

  useEffect(() => {
    if (isActive) {
      void loadKeySounds();
    }
  }, [isActive]);

  useEventListeners(
    "window",
    {
      keydown: (event) => {
        interceptKeyEvent(event);

        if (isDismissible) {
          wakeOnKeyDown(event);
        }
      },
    },
    { capture: true, enabled: isActive },
  );

  return (
    <div style={SCREENSAVER_STYLE} className={cx(styles.screensaver, isActive && styles.active)} {...dismissHandlers}>
      {isActive && (
        <>
          <Flock />
          {/* Covers the screensaver so a screen reader finds it wherever the user touches. Its `click` bubbles to the
              handlers above. */}
          <button ref={wakeButtonRef} type="button" className={styles.wakeButton} aria-label="Wake from screensaver" />
        </>
      )}
      <div className={styles.safariThemeColorFix} />
    </div>
  );
}
