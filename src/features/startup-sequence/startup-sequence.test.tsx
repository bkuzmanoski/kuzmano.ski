import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { playKeyDownSound, playKeyPressSound, playKeyUpSound, playStartupChimeSound } from "#/lib/audio/sounds.ts";
import { MIN_LOADING_DURATION_MS } from "#/lib/startup-sequence/phases.ts";
import { MOUSE_PRESS_INIT, SCREEN_READER_ACTIVATIONS, pressWithMouse } from "#/test-utils/press.ts";
import { stubVisibilityState } from "#/test-utils/visibility.ts";

import { StartupSequence } from "./startup-sequence.tsx";

const { needsAudioPriming, primeAudio } = vi.hoisted(() => ({ needsAudioPriming: vi.fn(), primeAudio: vi.fn() }));

vi.mock("#/lib/audio/context.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal, { needsAudioPriming, primeAudio }),
);

vi.mock("#/lib/audio/sounds.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal),
);

beforeEach(() => {
  needsAudioPriming.mockReturnValue(true);
  primeAudio.mockClear();
  vi.mocked(playKeyDownSound).mockClear();
  vi.mocked(playKeyUpSound).mockClear();
  vi.mocked(playKeyPressSound).mockClear();
  vi.mocked(playStartupChimeSound).mockClear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const beginPrompt = () => screen.getByRole("button", { name: "Press any key to begin" });
const illustration = (container: HTMLElement) =>
  container.querySelector('img[alt="Illustration of a classic Mac 128K"]')!;

async function renderWaitingForInput() {
  const view = render(<StartupSequence />);

  await act(async () => {
    vi.advanceTimersByTime(MIN_LOADING_DURATION_MS);
    await Promise.resolve();
  });

  return view;
}

test("the startup sequence begins without a press when no audio needs priming, once the page is visible", async () => {
  const setVisibilityState = stubVisibilityState("hidden");

  needsAudioPriming.mockReturnValue(false);
  render(<StartupSequence />);

  await act(async () => {
    vi.advanceTimersByTime(MIN_LOADING_DURATION_MS);
    await Promise.resolve();
  });

  expect(playStartupChimeSound).not.toHaveBeenCalled();

  await act(async () => {
    setVisibilityState("visible");
    await Promise.resolve();
  });

  expect(playStartupChimeSound).toHaveBeenCalledOnce();
});

test("pressing a key primes audio while the startup sequence waits for input", async () => {
  await renderWaitingForInput();

  fireEvent.keyDown(document, { key: "Enter" });

  expect(primeAudio).toHaveBeenCalledOnce();
});

test("pressing a key plays the key down sound, and releasing it plays the key up sound and begins the startup sequence", async () => {
  await renderWaitingForInput();

  fireEvent.keyDown(document, { key: "a", code: "KeyA" });

  expect(playKeyDownSound).toHaveBeenCalledOnce();
  expect(playStartupChimeSound).not.toHaveBeenCalled();

  fireEvent.keyUp(document, { key: "a", code: "KeyA" });

  expect(playKeyUpSound).toHaveBeenCalledOnce();
  expect(playStartupChimeSound).toHaveBeenCalledOnce();
});

test("holding a key until it repeats plays the key down sound once", async () => {
  await renderWaitingForInput();

  fireEvent.keyDown(document, { key: "a", code: "KeyA" });
  fireEvent.keyDown(document, { key: "a", code: "KeyA", repeat: true });

  expect(playKeyDownSound).toHaveBeenCalledOnce();
});

test("releasing a key that was pressed before the begin prompt appeared does not play the key up sound or begin the startup sequence", async () => {
  await renderWaitingForInput();

  fireEvent.keyUp(document, { key: "a", code: "KeyA" });

  expect(playKeyUpSound).not.toHaveBeenCalled();
  expect(playStartupChimeSound).not.toHaveBeenCalled();
});

test("pressing and releasing a key with the Command key held does not prime audio, play a key sound, or begin the startup sequence, even when the Command key is released first", async () => {
  await renderWaitingForInput();

  fireEvent.keyDown(document, { key: "k", code: "KeyK", metaKey: true });
  fireEvent.keyUp(document, { key: "k", code: "KeyK" });

  expect(primeAudio).not.toHaveBeenCalled();
  expect(playKeyDownSound).not.toHaveBeenCalled();
  expect(playKeyUpSound).not.toHaveBeenCalled();
  expect(playStartupChimeSound).not.toHaveBeenCalled();
});

test("pressing the mouse button primes audio and plays the key down sound, and releasing it plays the key up sound and begins the startup sequence", async () => {
  await renderWaitingForInput();

  pressWithMouse(beginPrompt());

  expect(primeAudio).toHaveBeenCalledOnce();
  expect(playKeyDownSound).toHaveBeenCalledOnce();
  expect(playStartupChimeSound).not.toHaveBeenCalled();

  fireEvent.pointerUp(beginPrompt(), MOUSE_PRESS_INIT);

  expect(playKeyUpSound).toHaveBeenCalledOnce();
  expect(playStartupChimeSound).toHaveBeenCalledOnce();
});

test("releasing the mouse button when it was pressed before the begin prompt appeared does not play the key up sound or begin the startup sequence", async () => {
  await renderWaitingForInput();

  fireEvent.pointerUp(document, { pointerType: "mouse" });

  expect(playKeyUpSound).not.toHaveBeenCalled();
  expect(playStartupChimeSound).not.toHaveBeenCalled();
});

test("a tap primes audio, plays the key press sound, and begins the startup sequence on release rather than on press", async () => {
  await renderWaitingForInput();

  fireEvent.pointerDown(document, { pointerType: "touch" });

  expect(primeAudio).not.toHaveBeenCalled();
  expect(playKeyDownSound).not.toHaveBeenCalled();

  fireEvent.pointerUp(document, { pointerType: "touch" });

  expect(primeAudio).toHaveBeenCalledOnce();
  expect(playKeyPressSound).toHaveBeenCalledOnce();
  expect(playStartupChimeSound).toHaveBeenCalledOnce();
});

test.each(SCREEN_READER_ACTIVATIONS)(
  "a screen reader's activate action on the begin prompt in %s primes audio and begins the startup sequence without playing a key sound",
  async (_, activate) => {
    await renderWaitingForInput();
    activate(beginPrompt());

    expect(primeAudio).toHaveBeenCalledOnce();
    expect(playStartupChimeSound).toHaveBeenCalledOnce();
    expect(playKeyDownSound).not.toHaveBeenCalled();
    expect(playKeyUpSound).not.toHaveBeenCalled();
  },
);

test("the `click` event of a mouse press that began before the begin prompt appeared does not begin the startup sequence", async () => {
  await renderWaitingForInput();
  fireEvent.click(beginPrompt(), { detail: 1 });

  expect(playStartupChimeSound).not.toHaveBeenCalled();
});

test.each([
  ["Enter", "Enter"],
  ["Space", " "],
])(
  "pressing the %s key on the begin prompt prevents its default action, so the browser does not dispatch a `click` event before the key is released",
  async (_, key) => {
    await renderWaitingForInput();
    expect(fireEvent.keyDown(beginPrompt(), { key })).toBe(false);
  },
);

test("pressing an activation key with a modifier on the begin prompt does not prevent its default action", async () => {
  await renderWaitingForInput();
  expect(fireEvent.keyDown(beginPrompt(), { key: " ", altKey: true })).toBe(true);
});

test("the begin prompt takes the focus when it appears", async () => {
  await renderWaitingForInput();
  expect(document.activeElement).toBe(beginPrompt());
});

test("the illustration is hidden from assistive technology while the loading cover shows the loading indicator and the begin prompt", async () => {
  const { container } = render(<StartupSequence />);

  expect(illustration(container).closest("[aria-hidden]")).not.toBeNull();

  await act(async () => {
    vi.advanceTimersByTime(MIN_LOADING_DURATION_MS);
    await Promise.resolve();
  });

  expect(beginPrompt()).toBeDefined();
  expect(illustration(container).closest("[aria-hidden]")).not.toBeNull();
});

test("the begin prompt is one element containing only its text", async () => {
  await renderWaitingForInput();
  expect(beginPrompt().childElementCount).toBe(0);
});

test("unmounting stops listening for the begin gesture", async () => {
  const { unmount } = await renderWaitingForInput();

  unmount();
  fireEvent.keyDown(document, { key: "Enter" });
  fireEvent.pointerUp(document);

  expect(primeAudio).not.toHaveBeenCalled();
});
