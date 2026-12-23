import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, test, vi } from "vitest";

import { playErrorSound, playSuccessSound } from "#/lib/audio/sounds.ts";

import { Alert } from "./alert.tsx";

vi.mock("#/lib/audio/sounds.ts", async (importOriginal) =>
  (await import("#/test-utils/audio.ts")).audioModuleMock(importOriginal, {}),
);

const CONTENT = {
  heading: { text: "Discard this message?" },
  message: "Your message will be lost.",
};
const PRIMARY_ACTION = { label: "OK", onAction: () => undefined };

const stubDialogBox = (rect: { x: number; y: number; width: number; height: number }) =>
  vi.spyOn(screen.getByRole("alertdialog"), "getBoundingClientRect").mockReturnValue(rect as DOMRect);

const escape = () =>
  fireEvent(screen.getByRole("alertdialog"), new Event("cancel", { bubbles: false, cancelable: true }));

test("a closed modal alert does not set the `open` attribute or render its actions", () => {
  render(
    <Alert
      {...CONTENT}
      open={false}
      primaryAction={{ label: "Discard", onAction: vi.fn<() => void>() }}
      secondaryAction={{ label: "Cancel", onAction: vi.fn<() => void>() }}
    />,
  );

  expect(screen.getByRole("alertdialog", { hidden: true }).hasAttribute("open")).toBe(false);
  expect(screen.queryAllByRole("button", { hidden: true })).toHaveLength(0);
});

test("a page-level alert renders with the `open` attribute", () => {
  render(<Alert message="There was a problem." modal={false} primaryAction={{ label: "Go Home", onAction: "/" }} />);
  expect(screen.getByRole("alertdialog")).toBeDefined();
});

test("a page-level alert renders its message", () => {
  render(
    <Alert message="This page doesn’t exist." modal={false} primaryAction={{ label: "Go Home", onAction: "/" }} />,
  );
  expect(screen.getByText("This page doesn’t exist.")).toBeDefined();
});

test("an alert without the `label` prop is named by its message", () => {
  render(<Alert message="There was a problem." open primaryAction={PRIMARY_ACTION} />);
  expect(screen.getByRole("alertdialog", { name: "There was a problem." })).toBeDefined();
});

test("an alert with the `label` prop is named by its label and described by its message", () => {
  render(<Alert label="Page not found" message="This page doesn’t exist." open primaryAction={PRIMARY_ACTION} />);
  expect(
    screen.getByRole("alertdialog", { name: "Page not found", description: "This page doesn’t exist." }),
  ).toBeDefined();
});

test("an open alert renders the actions it was given", () => {
  render(
    <Alert message="There was a problem." open primaryAction={{ label: "Reload", onAction: vi.fn<() => void>() }} />,
  );
  expect(screen.getByRole("button", { name: "Reload" })).toBeDefined();
});

test("the primary action receives focus when the alert opens", () => {
  render(
    <Alert
      {...CONTENT}
      open
      primaryAction={{ label: "Discard", onAction: vi.fn<() => void>() }}
      secondaryAction={{ label: "Cancel", onAction: vi.fn<() => void>() }}
    />,
  );
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Discard" }));
});

test("an alert with the `widgetContainerRef` prop renders the widget's element while closed, and is inert", () => {
  const widgetContainerRef = createRef<HTMLDivElement>();
  const { rerender } = render(
    <Alert {...CONTENT} open={false} widgetContainerRef={widgetContainerRef} primaryAction={PRIMARY_ACTION} />,
  );
  const widgetContainer = widgetContainerRef.current;
  const alert = screen.getByRole("alertdialog", { hidden: true });

  expect(alert.contains(widgetContainer)).toBe(true);
  expect(alert.hasAttribute("inert")).toBe(true);

  rerender(<Alert {...CONTENT} open widgetContainerRef={widgetContainerRef} primaryAction={PRIMARY_ACTION} />);

  expect(widgetContainerRef.current).toBe(widgetContainer); // Moving or replacing the element would reload the widget.
  expect(alert.hasAttribute("inert")).toBe(false);
});

test("an alert with the `widgetContainerRef` prop renders its icon while closed", () => {
  render(<Alert {...CONTENT} open={false} widgetContainerRef={createRef()} primaryAction={PRIMARY_ACTION} />);

  // The icon's column narrows the widget's element, whose width selects the size of the widget before the alert opens.
  expect(screen.getByRole("alertdialog", { hidden: true }).querySelector("span[aria-hidden]")).not.toBeNull();
});

test("the message receives the focus when an alert with the `widgetContainerRef` prop opens", () => {
  const widgetContainerRef = createRef<HTMLDivElement>();

  render(<Alert {...CONTENT} open widgetContainerRef={widgetContainerRef} primaryAction={PRIMARY_ACTION} />);

  expect(document.activeElement).toBe(screen.getByText(CONTENT.message));
});

test("the secondary action is rendered before the primary action", () => {
  render(
    <Alert
      {...CONTENT}
      open
      primaryAction={{ label: "Discard", onAction: vi.fn<() => void>() }}
      secondaryAction={{ label: "Cancel", onAction: vi.fn<() => void>() }}
    />,
  );
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Cancel", "Discard"]);
});

test("an alert without a secondary action has one action", () => {
  render(
    <Alert message="Your message is on its way." open primaryAction={{ label: "OK", onAction: vi.fn<() => void>() }} />,
  );
  expect(screen.getAllByRole("button")).toHaveLength(1);
});

test("a navigation action is rendered as a link", () => {
  render(<Alert message="There was a problem." modal={false} primaryAction={{ label: "Go Home", onAction: "/" }} />);

  expect(screen.getByRole("link", { name: "Go Home" }).getAttribute("href")).toBe("/");
  expect(screen.queryByRole("button", { name: "Go Home" })).toBeNull();
});

test("clicking an action invokes that action", () => {
  const onPrimary = vi.fn<() => void>();
  const onSecondary = vi.fn<() => void>();

  render(
    <Alert
      {...CONTENT}
      open
      primaryAction={{ label: "Discard", onAction: onPrimary }}
      secondaryAction={{ label: "Cancel", onAction: onSecondary }}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Discard" }));

  expect(onPrimary).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(onSecondary).toHaveBeenCalledOnce();
});

test("the Escape key invokes the secondary action without closing the dialog", () => {
  const onPrimary = vi.fn<() => void>();
  const onSecondary = vi.fn<() => void>();

  render(
    <Alert
      {...CONTENT}
      open
      primaryAction={{ label: "Discard", onAction: onPrimary }}
      secondaryAction={{ label: "Cancel", onAction: onSecondary }}
    />,
  );
  escape();

  expect(onSecondary).toHaveBeenCalledOnce();
  expect(onPrimary).not.toHaveBeenCalled();
  expect(screen.getByRole("alertdialog")).toBeDefined();
});

test("the Escape key invokes the primary action when there is no secondary action", () => {
  const onPrimary = vi.fn<() => void>();

  render(<Alert message="Your message is on its way." open primaryAction={{ label: "OK", onAction: onPrimary }} />);
  escape();

  expect(onPrimary).toHaveBeenCalledOnce();
});

test("pressing outside a modal alert plays the error sound", () => {
  render(
    <Alert
      {...CONTENT}
      open
      primaryAction={{ label: "Discard", onAction: vi.fn<() => void>() }}
      secondaryAction={{ label: "Cancel", onAction: vi.fn<() => void>() }}
    />,
  );
  stubDialogBox({ x: 100, y: 100, width: 400, height: 200 });
  vi.mocked(playErrorSound).mockClear();
  fireEvent.pointerDown(screen.getByRole("alertdialog"), { clientX: 40, clientY: 320 });

  expect(playErrorSound).toHaveBeenCalledOnce();
});

test("pressing within the alert, including its padding, does not play the error sound", () => {
  render(
    <Alert
      {...CONTENT}
      open
      primaryAction={{ label: "Discard", onAction: vi.fn<() => void>() }}
      secondaryAction={{ label: "Cancel", onAction: vi.fn<() => void>() }}
    />,
  );
  stubDialogBox({ x: 100, y: 100, width: 400, height: 200 });
  vi.mocked(playErrorSound).mockClear();
  fireEvent.pointerDown(screen.getByRole("alertdialog"), { clientX: 110, clientY: 110 });

  expect(playErrorSound).not.toHaveBeenCalled();
});

test("a modal alert plays an error sound when it opens", () => {
  const { rerender } = render(<Alert {...CONTENT} open={false} primaryAction={PRIMARY_ACTION} />);

  vi.mocked(playErrorSound).mockClear();
  rerender(<Alert {...CONTENT} open primaryAction={PRIMARY_ACTION} />);

  expect(playErrorSound).toHaveBeenCalledOnce();
});

test("an alert with a success sound plays it when it opens", () => {
  const { rerender } = render(<Alert {...CONTENT} sound="success" open={false} primaryAction={PRIMARY_ACTION} />);

  vi.mocked(playSuccessSound).mockClear();
  rerender(<Alert {...CONTENT} sound="success" open primaryAction={PRIMARY_ACTION} />);

  expect(playSuccessSound).toHaveBeenCalledOnce();
});

test("a silenced or page-level alert opens without playing a sound", () => {
  const { rerender } = render(<Alert {...CONTENT} sound="none" open={false} primaryAction={PRIMARY_ACTION} />);

  vi.mocked(playErrorSound).mockClear();
  rerender(<Alert {...CONTENT} sound="none" open primaryAction={PRIMARY_ACTION} />);
  render(<Alert {...CONTENT} modal={false} primaryAction={PRIMARY_ACTION} />);

  expect(playErrorSound).not.toHaveBeenCalled();
});
