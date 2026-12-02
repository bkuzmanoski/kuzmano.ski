import { useEffect, useRef, useState } from "react";

import { SCREENSAVER_IDLE_DELAY_MS } from "#/config/desktop.ts";
import { playKeyPressSounds } from "#/lib/audio/key-press-sounds.ts";
import { loadKeySounds } from "#/lib/audio/sounds.ts";
import { cx } from "#/lib/class-names.ts";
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

  return <canvas ref={canvasRef} className={styles.flock} />;
}

export function Screensaver() {
  const sleepState = useSleepState();
  const isStartupSequenceComplete = useIsStartupSequenceComplete();
  const prefersReducedMotion = usePrefersReducedMotion();
  const pressSoundHandlers = usePressSound({ defersTouchPressSound: true }); // A touch dismisses the screensaver at its `click`, so its sound waits for it.

  const isIdleSleepEnabled = isStartupSequenceComplete && !prefersReducedMotion && sleepState === "awake";
  const isActive = sleepState !== "awake";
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
    <div
      style={SCREENSAVER_STYLE}
      className={cx(styles.screensaver, isActive && styles.active)}
      aria-hidden
      {...dismissHandlers}
    >
      {isActive && <Flock />}
      <div className={styles.safariThemeColorFix} />
    </div>
  );
}
