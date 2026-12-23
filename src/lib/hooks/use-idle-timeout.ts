import { useEffect, useEffectEvent } from "react";

// Includes `focusin` and `scroll` as screen readers can navigate the page without dispatching key or pointer events,
// while still moving focus or scrolling elements into view.
const ACTIVITY_EVENTS = ["focusin", "keydown", "pointerdown", "pointermove", "scroll", "wheel"] as const;

/**
 * Calls `onIdle` once `delayMs` has passed without user activity. Listens in the capture phase so events stopped by
 * descendants and non-bubbling `scroll` events on elements still reset the timer.
 */
export function useIdleTimeout(delayMs: number, isEnabled: boolean, onIdle: () => void) {
  const reportIdle = useEffectEvent(onIdle);

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const activityController = new AbortController();

    let timer = setTimeout(reportIdle, delayMs);

    function restart() {
      clearTimeout(timer);
      timer = setTimeout(reportIdle, delayMs);
    }

    for (const type of ACTIVITY_EVENTS) {
      document.addEventListener(type, restart, { capture: true, passive: true, signal: activityController.signal });
    }

    return () => {
      clearTimeout(timer);
      activityController.abort();
    };
  }, [delayMs, isEnabled]);
}
