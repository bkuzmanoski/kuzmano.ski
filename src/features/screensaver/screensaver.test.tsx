import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { playClickSound, playKeyDownSound, playKeyUpSound } from "#/lib/audio/sounds.ts";
import { FADE_IN_DURATION_MS, sleep, wake } from "#/lib/screensaver/lifecycle.ts";
import { stubCanvasContext, stubImageLoad } from "#/test-utils/canvas.ts";
import {
  SCREEN_READER_ACTIVATIONS,
  SECOND_TOUCH_PRESS_INIT,
  TOUCH_PRESS_INIT,
  pressWithMouse,
} from "#/test-utils/press.ts";
import { advanceTimersBy } from "#/test-utils/timers.ts";

import { SPRITE_SIZE_PX, TOAST_SPEED_PX_PER_S } from "./flock.ts";
import { Screensaver } from "./screensaver.tsx";

vi.mock("#/lib/audio/sounds.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal),
);

const MOUSE_MOVE = { buttons: 0 };
const TOUCH_MOVE = { buttons: 1 };
const MAX_STAGGERED_WAIT_MS = ((window.innerWidth + SPRITE_SIZE_PX) / TOAST_SPEED_PX_PER_S) * 1000;

let canvasContext: ReturnType<typeof stubCanvasContext>;

beforeEach(() => {
  canvasContext = stubCanvasContext();
  stubImageLoad("loaded");
  vi.mocked(playClickSound).mockClear();
  vi.mocked(playKeyDownSound).mockClear();
  vi.mocked(playKeyUpSound).mockClear();
  vi.useFakeTimers();
});

afterEach(() => {
  act(wake);
  vi.useRealTimers();
});

const fadeIn = () => advanceTimersBy(FADE_IN_DURATION_MS);

function raise() {
  const { container } = render(<Screensaver />);

  act(sleep);
  fadeIn();

  return container.firstElementChild!;
}

const wakeButton = () => screen.getByRole("button", { name: "Wake from screensaver" });
const flockIn = (screensaver: Element) => screensaver.querySelector("canvas");

function renderControlUnderneath() {
  const onKeyDown = vi.fn();
  const onKeyUp = vi.fn();
  const { getByRole } = render(<button type="button" onKeyDown={onKeyDown} onKeyUp={onKeyUp} />);
  const control = getByRole("button");

  control.focus();

  return { control, onKeyDown, onKeyUp };
}

test("the flock is only in the DOM while the screensaver is up, and is removed when it is dismissed", () => {
  const screensaver = raise();

  expect(flockIn(screensaver)).not.toBeNull();

  act(wake);

  expect(flockIn(screensaver)).toBeNull();
});

test("the flock renders sprites after the screensaver rises", () => {
  raise();
  advanceTimersBy(MAX_STAGGERED_WAIT_MS);

  expect(canvasContext.drawImage).toHaveBeenCalled();
});

test("the flock stops rendering sprites when the screensaver is dismissed", () => {
  raise();
  advanceTimersBy(MAX_STAGGERED_WAIT_MS);
  act(wake);

  const drawImageCallCount = canvasContext.drawImage.mock.calls.length;

  expect(drawImageCallCount).toBeGreaterThan(0);

  advanceTimersBy(MAX_STAGGERED_WAIT_MS);

  expect(canvasContext.drawImage).toHaveBeenCalledTimes(drawImageCallCount);
});

test.each([
  ["a click", (target: Element) => fireEvent.click(target)],
  ["a mouse move", (target: Element) => fireEvent.pointerMove(target, MOUSE_MOVE)],
  ["a keypress", () => fireEvent.keyDown(document, { key: "a" })],
])("%s dismisses the screensaver", (_, dismiss) => {
  const screensaver = raise();

  dismiss(screensaver);

  expect(flockIn(screensaver)).toBeNull();
});

test.each(SCREEN_READER_ACTIVATIONS)(
  "a screen reader's activate action on the wake button in %s dismisses the screensaver without playing the click sound",
  (_, activate) => {
    const screensaver = raise();

    activate(wakeButton());

    expect(flockIn(screensaver)).toBeNull();
    expect(playClickSound).not.toHaveBeenCalled();
  },
);

test("the wake button takes the focus when the screensaver rises, and dismissing the screensaver returns the focus to the control underneath", () => {
  const { control } = renderControlUnderneath();

  raise();

  expect(document.activeElement).toBe(wakeButton());

  act(wake);

  expect(document.activeElement).toBe(control);
});

test("dismissing the screensaver returns the focus to the control underneath when it mounted while asleep in `StrictMode`", () => {
  const { control } = renderControlUnderneath();

  act(sleep);
  fadeIn();
  render(
    <StrictMode>
      <Screensaver />
    </StrictMode>,
  );

  expect(document.activeElement).toBe(wakeButton());

  act(wake);

  expect(document.activeElement).toBe(control);
});

test("a pointer move with a button pressed does not dismiss the screensaver", () => {
  const screensaver = raise();

  fireEvent.pointerMove(screensaver, TOUCH_MOVE);

  // The screensaver stays up for the rest of a tap, so the tap's final `click` is dispatched to it rather than to what
  // is under it.
  expect(flockIn(screensaver)).not.toBeNull();
});

test("input before the fade-in duration has elapsed does not dismiss the screensaver", () => {
  const { container } = render(<Screensaver />);
  const screensaver = container.firstElementChild!;

  act(sleep);
  fireEvent.pointerMove(screensaver, MOUSE_MOVE);
  fireEvent.click(screensaver);
  fireEvent.keyDown(document, { key: "a" });
  fadeIn();

  expect(flockIn(screensaver)).not.toBeNull();
});

test("pressing the mouse button on the screensaver plays the click sound", () => {
  const screensaver = raise();

  pressWithMouse(screensaver);

  expect(playClickSound).toHaveBeenCalledOnce();
});

test("a multi-touch press on the screensaver plays the click sound once, at the `click` event that dismisses it", () => {
  const screensaver = raise();

  fireEvent.pointerDown(screensaver, TOUCH_PRESS_INIT);
  fireEvent.pointerDown(screensaver, SECOND_TOUCH_PRESS_INIT);
  fireEvent.pointerUp(screensaver, SECOND_TOUCH_PRESS_INIT);
  fireEvent.pointerUp(screensaver, TOUCH_PRESS_INIT);

  expect(playClickSound).not.toHaveBeenCalled();

  fireEvent.click(screensaver, { detail: 1 });

  expect(playClickSound).toHaveBeenCalledOnce();
  expect(flockIn(screensaver)).toBeNull();
});

test("pressing a key that dismisses the screensaver plays the key down sound, and releasing it plays the key up sound once", () => {
  raise();

  fireEvent.keyDown(document, { key: "a", code: "KeyA" });

  expect(playKeyDownSound).toHaveBeenCalledOnce();
  expect(playKeyUpSound).not.toHaveBeenCalled();

  fireEvent.keyUp(document, { key: "a", code: "KeyA" });
  fireEvent.keyUp(document, { key: "a", code: "KeyA" });

  expect(playKeyUpSound).toHaveBeenCalledOnce();
});

test("a repeated key down event dismisses the screensaver without playing a key sound", () => {
  const screensaver = raise();

  fireEvent.keyDown(document, { key: "a", code: "KeyA", repeat: true });
  fireEvent.keyUp(document, { key: "a", code: "KeyA" });

  expect(flockIn(screensaver)).toBeNull();
  expect(playKeyDownSound).not.toHaveBeenCalled();
  expect(playKeyUpSound).not.toHaveBeenCalled();
});

test("the key press that dismisses the screensaver is withheld from the focused control underneath, and its default action is prevented", () => {
  const { control, onKeyDown, onKeyUp } = renderControlUnderneath();

  raise();

  expect(fireEvent.keyDown(control, { key: " ", code: "Space" })).toBe(false);
  expect(fireEvent.keyUp(control, { key: " ", code: "Space" })).toBe(false);
  expect(onKeyDown).not.toHaveBeenCalled();
  expect(onKeyUp).not.toHaveBeenCalled();
});

test("a key press while the screensaver fades in is withheld from the focused control underneath, and its default action is prevented", () => {
  const { control, onKeyDown } = renderControlUnderneath();

  render(<Screensaver />);
  act(sleep);

  const isDefaultAllowed = fireEvent.keyDown(control, { key: "a", code: "KeyA" });

  fadeIn();

  expect(isDefaultAllowed).toBe(false);
  expect(onKeyDown).not.toHaveBeenCalled();
});

test("the screensaver withholds a browser shortcut that dismisses it from the focused control underneath, but does not prevent its default action", () => {
  const { control, onKeyDown } = renderControlUnderneath();

  raise();

  expect(fireEvent.keyDown(control, { key: "r", code: "KeyR", metaKey: true })).toBe(true);
  expect(onKeyDown).not.toHaveBeenCalled();
});

test("the screensaver withholds a function key that dismisses it from the focused control underneath, but does not prevent its default action", () => {
  const { control, onKeyDown } = renderControlUnderneath();

  raise();

  expect(fireEvent.keyDown(control, { key: "F5", code: "F5" })).toBe(true);
  expect(onKeyDown).not.toHaveBeenCalled();
});

test("after the screensaver misses a key's release, the next press and release of the key reach the focused control underneath, without the key up sound", () => {
  const { control, onKeyDown, onKeyUp } = renderControlUnderneath();

  raise();
  act(() => {
    fireEvent.keyDown(control, { key: "k", code: "KeyK", metaKey: true }); // macOS does not send a key up event for K while ⌘ is held.
  });
  fireEvent.keyDown(control, { key: "k", code: "KeyK" });
  fireEvent.keyUp(control, { key: "k", code: "KeyK" });

  expect(onKeyDown).toHaveBeenCalledOnce();
  expect(onKeyUp).toHaveBeenCalledOnce();
  expect(playKeyUpSound).not.toHaveBeenCalled();
});

test("a key press after the screensaver is dismissed reaches the focused control underneath", () => {
  const { control, onKeyDown } = renderControlUnderneath();

  raise();
  act(() => {
    fireEvent.keyDown(control, { key: "a", code: "KeyA" });
  });
  fireEvent.keyUp(control, { key: "a", code: "KeyA" });
  fireEvent.keyDown(control, { key: "b", code: "KeyB" });

  expect(onKeyDown).toHaveBeenCalledOnce();
});
