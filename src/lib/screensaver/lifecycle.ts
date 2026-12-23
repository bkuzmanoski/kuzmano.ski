import { useSyncExternalStore } from "react";

import { isTouchOnly } from "../device.ts";
import { createEmitter } from "../emitter.ts";

import { clearScreensaverThemeColor, setScreensaverThemeColor } from "./theme-color.ts";

export const FADE_IN_DURATION_MS = 300;

/**
 * Only `asleep` responds to input. The gesture that selected Sleep from the menu must not carry through and dismiss the
 * screensaver, so `falling-asleep` ignores input.
 */
export type SleepState = "awake" | "falling-asleep" | "asleep";

let sleepState: SleepState = "awake";

// This store is hand-rolled instead of using `createClientStore` because it has no client-only initial value: the
// desktop is awake on the server and first client paint, and only transitions change it.
const { emit, subscribe } = createEmitter();
const getState = () => sleepState;
const serverState = (): SleepState => "awake";

function enter(nextState: SleepState) {
  sleepState = nextState;

  // The browser chrome follows the screensaver up and back down with it (see `/src/lib/screensaver/theme-color.ts`).
  if (nextState === "awake") {
    clearScreensaverThemeColor();
  } else {
    setScreensaverThemeColor();
  }

  emit();
}

/** Puts the desktop to sleep, raising the screensaver over it. */
export function sleep() {
  if (sleepState === "awake") {
    enter("falling-asleep");
    setTimeout(() => enter("asleep"), FADE_IN_DURATION_MS); // Only this timer leaves the `falling-asleep` state, so it does not need a guard of its own.
  }
}

/**
 * Puts the desktop to sleep when the user is idle. Does not sleep when:
 *
 * - The device is touch-only, as TalkBack and VoiceOver on iOS do not dispatch pointer or key events while the user
 *   reads or navigates, so they would be mistaken for idle.
 * - A dialog is open, as modal dialogs render in the browser's top layer, above the screensaver.
 */
export function sleepOnIdle() {
  if (!isTouchOnly() && !document.querySelector("dialog[open]")) {
    sleep();
  }
}

/** Wakes the desktop. Ignored while the screensaver is still on its way up. */
export function wake() {
  if (sleepState === "asleep") {
    enter("awake");
  }
}

export const useSleepState = () => useSyncExternalStore(subscribe, getState, serverState);
