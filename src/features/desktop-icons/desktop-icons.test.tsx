import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import menuStyles from "#/components/menu.module.css";
import { DESTINATION_ORDER } from "#/config/navigation.ts";
import { playClickSound, playHoverSound } from "#/lib/audio/sounds.ts";
import { ICON_POSITIONS_STORAGE_KEY } from "#/lib/desktop-icons/positions.ts";
import { LONG_PRESS_DURATION_MS } from "#/lib/menu/use-context-menu-press.ts";
import { CANCELED_OUTSIDE_TOUCH_GRACE_PERIOD_MS } from "#/lib/menu/use-outside-touch-dismissal.ts";
import { DOUBLE_PRESS_INTERVAL_MS } from "#/lib/press/use-double-press.ts";
import type * as StartupSequenceLifecycle from "#/lib/startup-sequence/lifecycle.ts";
import { ZoomRectContext } from "#/lib/window-manager/use-zoom-rect.ts";
import type { WindowContent, WindowId, WindowRecord } from "#/lib/window-manager/window.ts";
import { DESTINATIONS } from "#/site/navigation.ts";
import { movePointerOver, releasePointerOver, runActivationFlash, stubCloseWatcher } from "#/test-utils/menu.ts";
import {
  MOUSE_PRESS_INIT,
  SCREEN_READER_ACTIVATIONS,
  TOUCH_PRESS_INIT,
  pressAndRelease,
  pressWithMouse,
} from "#/test-utils/press.ts";
import { advanceTimersBy, advanceTimersToNextFrame } from "#/test-utils/timers.ts";
import { stubVisualViewport } from "#/test-utils/visual-viewport.ts";

import { DesktopIcons } from "./desktop-icons.tsx";

let windowContent: WindowRecord<WindowContent> = {};
let focusedWindow: WindowId | null = null;
let notFoundRoute: string | null = null;
let isStartupSequenceComplete = true;

const open = vi.hoisted(() => vi.fn());
const focusDesktop = vi.hoisted(() => vi.fn());

vi.mock("#/lib/window-manager/context.ts", async () =>
  (await import("#/test-utils/window-manager.ts")).windowManagerMock({
    actions: { open, focusDesktop },
    content: () => windowContent,
    focusedWindow: () => focusedWindow,
    notFoundRoute: () => notFoundRoute,
  }),
);
vi.mock("#/lib/startup-sequence/lifecycle.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof StartupSequenceLifecycle>()),
  useIsStartupSequenceComplete: () => isStartupSequenceComplete,
}));
vi.mock("#/lib/audio/sounds.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal, {}),
);

beforeEach(() => {
  vi.useFakeTimers();
  windowContent = {};
  focusedWindow = null;
  notFoundRoute = null;
  isStartupSequenceComplete = true;
  open.mockClear();
  vi.mocked(playClickSound).mockClear();
  vi.mocked(playHoverSound).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, "elementFromPoint");
});

const ICON_LABELS = DESTINATION_ORDER.map((id) => DESTINATIONS[id].title);
const PRESS_POINT = { clientX: 100, clientY: 200 };
const TOUCH_PRESS = { ...TOUCH_PRESS_INIT, ...PRESS_POINT };
const SECONDARY_MOUSE_PRESS = { ...MOUSE_PRESS_INIT, button: 2, ...PRESS_POINT };
const CLEAN_UP_LABEL = "Clean Up Desktop";

const desktop = () => screen.getByRole("main");
const icon = (index: number) => screen.getByLabelText(ICON_LABELS[index]!);
const desktopMenu = () => screen.queryByRole("menu");
const cleanUpDesktopMenuItem = () => screen.getByRole("menuitem", { name: CLEAN_UP_LABEL });

function renderDesktop() {
  render(
    <main data-desktop="">
      <DesktopIcons />
    </main>,
  );
}

function renderIcons() {
  const { rerender } = render(<DesktopIcons />);
  return (nextFocusedWindow: WindowId | null, nextNotFoundRoute: string | null = null) => {
    focusedWindow = nextFocusedWindow;
    notFoundRoute = nextNotFoundRoute;
    rerender(<DesktopIcons />);
  };
}

function openWindow(setFocusedWindow: (id: WindowId | null) => void, id: WindowId) {
  setFocusedWindow(id);
  (document.activeElement as HTMLElement | null)?.blur();
}

// Drags the first icon away from its default position and returns its original `left` style.
function dragFirstIconAway() {
  const defaultLeft = icon(0).style.left;

  fireEvent.pointerDown(icon(0), { ...TOUCH_PRESS, clientX: 0, clientY: 0 });
  fireEvent.pointerMove(window, { pointerId: 1, buttons: 1, clientX: -200, clientY: 200 });
  advanceTimersToNextFrame(); // The drag reports its move in an animation frame.
  fireEvent.pointerUp(window, { pointerId: 1 });

  return defaultLeft;
}

function longPressDesktop() {
  fireEvent.pointerDown(desktop(), TOUCH_PRESS);
  advanceTimersBy(LONG_PRESS_DURATION_MS);
}

test("opening an icon's window grows a zoom rect from the icon", () => {
  const showZoomRect = vi.fn();
  const iconRect = new DOMRect(10, 20, 30, 40);

  render(
    <ZoomRectContext value={showZoomRect}>
      <DesktopIcons />
    </ZoomRectContext>,
  );
  vi.spyOn(icon(0), "getBoundingClientRect").mockReturnValue(iconRect);
  fireEvent.keyDown(icon(0), { key: "Enter" });

  expect(open).toHaveBeenCalledTimes(1);
  expect(showZoomRect).toHaveBeenCalledExactlyOnceWith({ windowId: "entry", from: iconRect });
});

test.each(DESTINATION_ORDER)("the %s icon renders a different glyph while a window is open at its route", (id) => {
  const { type, title, route } = DESTINATIONS[id];
  const glyphMarkup = () => screen.getByLabelText(title).querySelector("svg")?.outerHTML;
  const { rerender } = render(<DesktopIcons />);
  const closedGlyphMarkup = glyphMarkup();

  windowContent = { [type]: { route, title } };
  rerender(<DesktopIcons />);

  expect(closedGlyphMarkup).toBeDefined();
  expect(glyphMarkup()).not.toBe(closedGlyphMarkup);
});

test("pressing an arrow key when the desktop has focus focuses the first icon", () => {
  renderIcons();
  fireEvent.keyDown(document.body, { key: "ArrowDown" });

  expect(document.activeElement).toBe(icon(0));
});

test("pressing an arrow key when a window has focus does not focus an icon", () => {
  const setFocusedWindow = renderIcons();

  setFocusedWindow("entry");
  fireEvent.keyDown(document.body, { key: "ArrowDown" });

  expect(document.activeElement).toBe(document.body);
});

test("pressing an arrow key before the startup sequence completes does not focus an icon", () => {
  isStartupSequenceComplete = false;
  renderIcons();
  fireEvent.keyDown(document.body, { key: "ArrowDown" });

  expect(document.activeElement).toBe(document.body);
});

test("pressing the empty desktop clears the selection and makes the first icon the tab stop again", () => {
  renderDesktop();
  act(() => icon(1).focus()); // Focusing an icon selects it.

  expect(icon(1).tabIndex).toBe(0);

  fireEvent.pointerDown(desktop());

  expect(icon(1).tabIndex).toBe(-1);
  expect(icon(0).tabIndex).toBe(0);
});

test("closing the last window by a pointer press focuses the selected icon, and the Enter key still opens it", () => {
  const setFocusedWindow = renderIcons();

  icon(1).focus();
  fireEvent.keyDown(icon(1), { key: "Enter" });

  expect(open).toHaveBeenCalledTimes(1);

  openWindow(setFocusedWindow, "entry");
  fireEvent.pointerDown(document.body);
  setFocusedWindow(null);

  expect(document.activeElement).toBe(icon(1));

  fireEvent.keyDown(icon(1), { key: "Enter" });

  expect(open).toHaveBeenCalledTimes(2);
});

test("closing the last window by a keyboard action focuses the icon that is the tab stop when no icon is selected", () => {
  const setFocusedWindow = renderIcons();

  openWindow(setFocusedWindow, "entry");
  fireEvent.keyDown(document.body, { key: "w", code: "KeyW", altKey: true });
  setFocusedWindow(null);

  expect(document.activeElement).toBe(icon(0));
  expect(icon(0).tabIndex).toBe(0);
});

test.each(SCREEN_READER_ACTIVATIONS)(
  "closing the last window by a screen reader's activate action in %s focuses the icon that is the tab stop",
  (_browser, activate) => {
    const setFocusedWindow = renderIcons();

    openWindow(setFocusedWindow, "entry");
    render(<button type="button">Close</button>);
    activate(screen.getByRole("button", { name: "Close" }));
    setFocusedWindow(null);

    expect(document.activeElement).toBe(icon(0));
  },
);

test("holding the Enter key opens the icon's window once", () => {
  render(<DesktopIcons />);
  fireEvent.keyDown(icon(0), { key: "Enter" });
  fireEvent.keyDown(icon(0), { key: "Enter", repeat: true });

  expect(open).toHaveBeenCalledOnce();
});

test("holding Alt and the O key opens the icon's window once", () => {
  render(<DesktopIcons />);
  fireEvent.keyDown(icon(0), { code: "KeyO", altKey: true });
  fireEvent.keyDown(icon(0), { code: "KeyO", altKey: true, repeat: true });

  expect(open).toHaveBeenCalledOnce();
});

test("the Enter key with a modifier key does not open the icon's window, or prevent the key's default action", () => {
  render(<DesktopIcons />);

  expect(fireEvent.keyDown(icon(0), { key: "Enter", metaKey: true })).toBe(true);
  expect(open).not.toHaveBeenCalled();
});

test("closing the last window by a pointer press leaves the focus on the body when no icon is selected", () => {
  const setFocusedWindow = renderIcons();

  openWindow(setFocusedWindow, "entry");
  fireEvent.pointerDown(document.body);
  setFocusedWindow(null);

  expect(document.activeElement).toBe(document.body);
});

test("dismissing the not-found alert by a keyboard action focuses the icon that is the tab stop", () => {
  const setDesktopState = renderIcons();

  setDesktopState(null, "/missing");
  fireEvent.keyDown(document.body, { key: "Enter" });
  setDesktopState(null, null);

  expect(document.activeElement).toBe(icon(0));
});

test("activating the desktop when it first renders does not focus an icon", () => {
  renderIcons();
  expect(document.activeElement).toBe(document.body);
});

test("closing the last window does not focus an icon when another element has the focus", () => {
  const setFocusedWindow = renderIcons();
  const buttonElement = document.body.appendChild(document.createElement("button"));

  icon(0).focus();
  openWindow(setFocusedWindow, "entry");
  buttonElement.focus();
  fireEvent.keyDown(buttonElement, { key: "w", code: "KeyW", altKey: true });
  setFocusedWindow(null);

  expect(document.activeElement).toBe(buttonElement);

  buttonElement.remove();
});

test("a `contextmenu` event on the desktop prevents its default action, plays the click sound, and opens a menu named `Desktop` at the press position with the `Clean Up Desktop` item", () => {
  renderDesktop();

  expect(fireEvent.contextMenu(desktop(), PRESS_POINT)).toBe(false);

  const menu = screen.getByRole("menu", { name: "Desktop" });

  expect(menu.parentElement!.style.getPropertyValue("--menu-press-x")).toBe(`${PRESS_POINT.clientX}px`);
  expect(menu.parentElement!.style.getPropertyValue("--menu-press-y")).toBe(`${PRESS_POINT.clientY}px`);
  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([CLEAN_UP_LABEL]);
  expect(playClickSound).toHaveBeenCalledOnce();
});

test("a `contextmenu` event on an icon does not open the desktop menu or prevent its default action", () => {
  renderDesktop();

  expect(fireEvent.contextMenu(icon(0), PRESS_POINT)).toBe(true);
  expect(desktopMenu()).toBeNull();
});

test("the desktop menu moves the focus to itself when it opens, and closes on a press outside it", () => {
  renderDesktop();
  fireEvent.contextMenu(desktop(), PRESS_POINT);

  expect(document.activeElement).toBe(desktopMenu());

  pressWithMouse(document.body);

  expect(desktopMenu()).toBeNull();
});

test("a `contextmenu` event on the desktop menu prevents its default action without closing the menu", () => {
  renderDesktop();
  fireEvent.contextMenu(desktop(), PRESS_POINT);

  expect(fireEvent.contextMenu(cleanUpDesktopMenuItem(), PRESS_POINT)).toBe(false);
  expect(desktopMenu()).not.toBeNull();
});

test("the Down arrow key moves the highlight in the desktop menu, the Right arrow key does not close it, and the Escape key closes it", () => {
  renderDesktop();
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  fireEvent.keyDown(desktopMenu()!, { key: "ArrowDown" });

  expect(desktopMenu()!.getAttribute("aria-activedescendant")).toBe(cleanUpDesktopMenuItem().id);

  fireEvent.keyDown(desktopMenu()!, { key: "ArrowRight" });

  expect(desktopMenu()).not.toBeNull();

  fireEvent.keyDown(desktopMenu()!, { key: "Escape" });

  expect(desktopMenu()).toBeNull();
});

test.each([["Escape"], ["Tab"]])(
  "pressing the %s key in the desktop menu closes it and restores the focus to the previously focused element",
  (key) => {
    renderDesktop();
    icon(1).focus();
    fireEvent.contextMenu(desktop(), PRESS_POINT);

    expect(document.activeElement).toBe(desktopMenu());

    fireEvent.keyDown(desktopMenu()!, { key });

    expect(desktopMenu()).toBeNull();
    expect(document.activeElement).toBe(icon(1));
  },
);

test("a close request closes the desktop menu and restores focus to the previously focused element", () => {
  const { requestClose } = stubCloseWatcher();

  renderDesktop();
  icon(1).focus();
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  act(requestClose);

  expect(desktopMenu()).toBeNull();
  expect(document.activeElement).toBe(icon(1));
});

test("the Tab key in the desktop menu does not prevent its default action when the menu restores the focus to an element", () => {
  renderDesktop();
  icon(1).focus();
  fireEvent.contextMenu(desktop(), PRESS_POINT);

  expect(fireEvent.keyDown(desktopMenu()!, { key: "Tab" })).toBe(true);
});

test("the Tab key in the desktop menu prevents its default action when the body had the focus before the menu opened", () => {
  // The browser would otherwise move the focus from the menu to whatever follows it at the end of the body.
  renderDesktop();
  fireEvent.contextMenu(desktop(), PRESS_POINT);

  expect(fireEvent.keyDown(desktopMenu()!, { key: "Tab" })).toBe(false);
  expect(desktopMenu()).toBeNull();
});

test("choosing the desktop menu item restores focus to the previously focused element", () => {
  renderDesktop();
  icon(1).focus();
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  fireEvent.keyDown(desktopMenu()!, { key: "ArrowDown" });
  fireEvent.keyDown(desktopMenu()!, { key: "Enter" });
  runActivationFlash();

  expect(desktopMenu()).toBeNull();
  expect(document.activeElement).toBe(icon(1));
});

test("the Enter key on the desktop menu item plays the click sound at once, and resets the icon positions and closes the menu after the activation flash", () => {
  renderDesktop();

  const defaultLeft = dragFirstIconAway();

  vi.mocked(playClickSound).mockClear();
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  fireEvent.keyDown(desktopMenu()!, { key: "ArrowDown" });
  fireEvent.keyDown(desktopMenu()!, { key: "Enter" });

  expect(playClickSound).toHaveBeenCalledTimes(2); // The menu opening and the item activating.
  expect(icon(0).style.left).not.toBe(defaultLeft);

  runActivationFlash();

  expect(icon(0).style.left).toBe(defaultLeft);
  expect(localStorage.getItem(ICON_POSITIONS_STORAGE_KEY)).toBeNull();
  expect(desktopMenu()).toBeNull();
});

test("a secondary press that opens the desktop menu resets the icon positions when it moves to the item and releases there", () => {
  renderDesktop();

  const defaultLeft = dragFirstIconAway();

  expect(localStorage.getItem(ICON_POSITIONS_STORAGE_KEY)).not.toBeNull();

  fireEvent.pointerDown(desktop(), SECONDARY_MOUSE_PRESS);
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  movePointerOver(cleanUpDesktopMenuItem());
  releasePointerOver(cleanUpDesktopMenuItem(), { button: 2 });
  runActivationFlash();

  expect(icon(0).style.left).toBe(defaultLeft);
  expect(localStorage.getItem(ICON_POSITIONS_STORAGE_KEY)).toBeNull();
});

test("the desktop menu stays open without activating the item when the secondary press that opened it releases where it began", () => {
  renderDesktop();
  fireEvent.pointerDown(desktop(), SECONDARY_MOUSE_PRESS);
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  releasePointerOver(cleanUpDesktopMenuItem(), { button: 2, ...PRESS_POINT });
  runActivationFlash();

  expect(desktopMenu()).not.toBeNull();
});

test("a long press on the desktop plays the click sound and opens the desktop menu", () => {
  renderDesktop();
  longPressDesktop();

  expect(screen.getByRole("menu", { name: "Desktop" })).toBeTruthy();
  expect(playClickSound).toHaveBeenCalledOnce();
});

test("a long press that opens the desktop menu plays the hover sound and highlights the item when it slides to it, and resets the icon positions when it releases there", () => {
  renderDesktop();

  const defaultLeft = dragFirstIconAway();

  vi.mocked(playClickSound).mockClear();
  longPressDesktop();
  movePointerOver(cleanUpDesktopMenuItem());

  expect(playHoverSound).toHaveBeenCalledOnce();
  expect(desktopMenu()!.getAttribute("aria-activedescendant")).toBe(cleanUpDesktopMenuItem().id);

  releasePointerOver(cleanUpDesktopMenuItem());

  expect(playClickSound).toHaveBeenCalledTimes(2); // The menu opening and the item activating.

  runActivationFlash();

  expect(icon(0).style.left).toBe(defaultLeft);
  expect(localStorage.getItem(ICON_POSITIONS_STORAGE_KEY)).toBeNull();
});

test("the desktop menu stays open without activating the item when the long press that opened it releases where it began", () => {
  renderDesktop();
  longPressDesktop();
  releasePointerOver(cleanUpDesktopMenuItem(), PRESS_POINT);
  runActivationFlash();

  expect(desktopMenu()).not.toBeNull();
});

test("the desktop menu stays open when the long press that opened it releases outside the menu, and closes when the next touch outside it ends", () => {
  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });

  expect(desktopMenu()).not.toBeNull();

  fireEvent.pointerDown(document.body, TOUCH_PRESS);

  expect(desktopMenu()).not.toBeNull();

  fireEvent.pointerUp(document.body, TOUCH_PRESS);

  expect(desktopMenu()).toBeNull();
});

test("a long press that opens the desktop menu focuses the desktop", () => {
  renderDesktop();
  longPressDesktop();

  expect(desktopMenu()).not.toBeNull();
  expect(focusDesktop).toHaveBeenCalledOnce();
});

test("a touch `contextmenu` event whose `pointerdown` reached another element opens the desktop menu above the press point and focuses the desktop", () => {
  // Chrome on Android can adjust a touch's `pointerdown` onto a window beside the desktop without adjusting
  // `contextmenu`.
  renderDesktop();
  fireEvent.pointerDown(document.body, TOUCH_PRESS);
  fireEvent(desktop(), new PointerEvent("contextmenu", { bubbles: true, cancelable: true, ...TOUCH_PRESS }));

  expect(desktopMenu()!.classList).toContain(menuStyles.abovePoint);
  expect(focusDesktop).toHaveBeenCalledOnce();
});

test("a `contextmenu` event without a press opens the desktop menu without focusing the desktop", () => {
  renderDesktop();
  fireEvent.contextMenu(desktop(), PRESS_POINT);

  expect(desktopMenu()).not.toBeNull();
  expect(focusDesktop).not.toHaveBeenCalled();
});

test("a long press on the desktop while the desktop menu is open opens a menu that stays open when the press ends", () => {
  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });

  const secondPress = { ...TOUCH_PRESS, pointerId: 2 };

  fireEvent.pointerDown(desktop(), secondPress);
  advanceTimersBy(LONG_PRESS_DURATION_MS);
  fireEvent.pointerUp(desktop(), secondPress);

  expect(desktopMenu()).not.toBeNull();
});

test("the desktop menu closes when a touch outside it scrolls the page", () => {
  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerDown(document.body, TOUCH_PRESS);
  fireEvent.pointerCancel(document.body, TOUCH_PRESS);
  fireEvent.scroll(document);

  expect(desktopMenu()).toBeNull();
});

test("the desktop menu closes when a touch outside it zooms the page", () => {
  const viewport = stubVisualViewport();

  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerDown(document.body, TOUCH_PRESS);
  fireEvent.pointerCancel(document.body, TOUCH_PRESS);
  act(() => {
    viewport.dispatchEvent(new Event("resize"));
  });

  expect(desktopMenu()).toBeNull();
});

test("a tap on an icon that is not selected only selects it, and a later tap opens it", () => {
  renderDesktop();

  const tap = () => {
    pressAndRelease(icon(0), TOUCH_PRESS);
    advanceTimersBy(DOUBLE_PRESS_INTERVAL_MS + 1);
  };

  tap();

  expect(document.activeElement).toBe(icon(0));
  expect(open).not.toHaveBeenCalled();

  tap();

  expect(open).toHaveBeenCalledOnce();
});

test("a touch drag on an icon canceled by the browser returns the icon to its starting position without playing the click sound", () => {
  render(<DesktopIcons />);

  const targetIcon = icon(0);
  const initialLeft = targetIcon.style.left;
  const initialTop = targetIcon.style.top;

  fireEvent.pointerDown(targetIcon, { ...TOUCH_PRESS_INIT, clientX: 100, clientY: 100 });
  vi.mocked(playClickSound).mockClear();
  fireEvent.pointerMove(window, { ...TOUCH_PRESS_INIT, buttons: 1, clientX: 40, clientY: 100 });
  advanceTimersToNextFrame();

  expect(targetIcon.style.left).not.toBe(initialLeft);

  fireEvent.pointerCancel(window, TOUCH_PRESS_INIT);

  expect(targetIcon.style.left).toBe(initialLeft);
  expect(targetIcon.style.top).toBe(initialTop);
  expect(playClickSound).not.toHaveBeenCalled();
});

test("the desktop menu stays open when the page scrolls or zooms once `CANCELED_OUTSIDE_TOUCH_GRACE_PERIOD_MS` has elapsed since a canceled touch outside it", () => {
  const viewport = stubVisualViewport();

  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerDown(document.body, TOUCH_PRESS);
  fireEvent.pointerCancel(document.body, TOUCH_PRESS);

  expect(desktopMenu()).not.toBeNull();

  advanceTimersBy(CANCELED_OUTSIDE_TOUCH_GRACE_PERIOD_MS);
  fireEvent.scroll(document);
  act(() => {
    viewport.dispatchEvent(new Event("resize"));
  });

  expect(desktopMenu()).not.toBeNull();
});

test("the desktop menu closes when the first touch outside it ends while a second touch is held", () => {
  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerDown(document.body, TOUCH_PRESS);
  fireEvent.pointerDown(document.body, { ...TOUCH_PRESS, pointerId: 2, isPrimary: false });
  fireEvent.pointerUp(document.body, TOUCH_PRESS);

  expect(desktopMenu()).toBeNull();
});

test("a canceled touch outside the desktop menu that moved the focus closes the menu once `CANCELED_OUTSIDE_TOUCH_GRACE_PERIOD_MS` elapses", () => {
  const outsideButton = document.body.appendChild(document.createElement("button"));

  outsideButton.addEventListener("pointerdown", () => outsideButton.focus());
  renderDesktop();
  longPressDesktop();
  releasePointerOver(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerDown(outsideButton, TOUCH_PRESS);
  fireEvent.pointerCancel(outsideButton, TOUCH_PRESS);

  expect(desktopMenu()).not.toBeNull();

  advanceTimersBy(CANCELED_OUTSIDE_TOUCH_GRACE_PERIOD_MS);

  expect(desktopMenu()).toBeNull();

  outsideButton.remove();
});

test("the desktop menu closes when the secondary press that opened it releases outside the menu", () => {
  renderDesktop();
  fireEvent.pointerDown(desktop(), SECONDARY_MOUSE_PRESS);
  fireEvent.contextMenu(desktop(), PRESS_POINT);
  releasePointerOver(document.body, { button: 2, clientX: 0, clientY: 0 });

  expect(desktopMenu()).toBeNull();
});

test("a long press opens the desktop menu above the press point, and a secondary mouse press opens it below", () => {
  renderDesktop();
  longPressDesktop();

  expect(desktopMenu()!.classList).toContain(menuStyles.abovePoint);

  fireEvent.pointerDown(document.body, TOUCH_PRESS);
  fireEvent.pointerDown(desktop(), SECONDARY_MOUSE_PRESS);
  fireEvent.contextMenu(desktop(), PRESS_POINT);

  expect(desktopMenu()!.classList).not.toContain(menuStyles.abovePoint);
});
