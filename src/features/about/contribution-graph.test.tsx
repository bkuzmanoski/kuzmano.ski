import { readFileSync } from "node:fs";
import { join } from "node:path";

import { act, screen } from "@testing-library/react";
import postcss from "postcss";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { GITHUB_PROFILE_URL, GITHUB_USERNAME } from "#/config/site.ts";
import { SCROLL_PANE_VIEWPORT_SELECTOR } from "#/features/window-manager/scroll-pane.tsx";
import { CONTRIBUTION_LEVEL_COUNT } from "#/lib/github/contributions.ts";
import type { ContributionCalendar } from "#/lib/github/contributions.ts";
import { stubResizeObserver } from "#/test-utils/resize-observer.ts";
import { renderInRouterContext } from "#/test-utils/router-context.tsx";

import styles from "./contribution-graph.module.css";
import { ContributionGraph } from "./contribution-graph.tsx";

import type { Rule } from "postcss";

const useContributionCalendar = vi.hoisted(() => vi.fn<() => ContributionCalendar | null | undefined>());

vi.mock("#/lib/github/use-contribution-calendar.ts", () => ({ useContributionCalendar }));

const prefersReducedMotion = vi.hoisted(() => ({ matches: false }));

vi.mock("#/lib/hooks/use-prefers-reduced-motion.ts", () => ({
  usePrefersReducedMotion: () => prefersReducedMotion.matches,
}));

let notifyResizeObservers: ReturnType<typeof stubResizeObserver>;

beforeEach(() => {
  useContributionCalendar.mockReset();
  notifyResizeObservers = stubResizeObserver();
  prefersReducedMotion.matches = false;
});

// Partial first week starting on Wednesday, followed by a full Sunday-start week.
const WEEKS = [
  [
    { date: "2026-01-07", count: 0 },
    { date: "2026-01-08", count: 1 },
    { date: "2026-01-09", count: 2 },
    { date: "2026-01-10", count: 3 },
  ],
  Array.from({ length: 7 }, (_, index) => ({ date: `2026-01-${String(index + 11)}`, count: index + 4 })),
];

const SCROLL_PANE_HEIGHT_PX = 600;
const SCROLL_PANE_SCROLL_PADDING_BOTTOM_PX = 16;
const FIGURE_HEIGHT_PX = 200;

const contributionGraphInScrollPane = () => (
  <div data-scroll-pane-viewport>
    <ContributionGraph />
  </div>
);
const contributionGraphInScrollPaneContent = () => (
  <div data-scroll-pane-viewport style={{ scrollPaddingBottom: `${SCROLL_PANE_SCROLL_PADDING_BOTTOM_PX}px` }}>
    <article>
      <ContributionGraph />
    </article>
  </div>
);
const contributionCalendar = (overrides: Partial<ContributionCalendar> = {}): ContributionCalendar => ({
  total: 1234,
  weeks: WEEKS,
  ...overrides,
});
const cellsIn = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>(`.${styles.grid} [data-level]`),
];
const plotWeekCountIn = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(`.${styles.plot}`)?.style.getPropertyValue("--contribution-graph-week-count");

function placeFigure(topPx: number, onMeasureFigure?: (figure: Element) => void) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.matches(SCROLL_PANE_VIEWPORT_SELECTOR)) {
      return new DOMRect(0, 0, 800, SCROLL_PANE_HEIGHT_PX);
    }

    if (this.tagName !== "FIGURE") {
      return new DOMRect();
    }

    onMeasureFigure?.(this);

    return new DOMRect(0, topPx, 800, FIGURE_HEIGHT_PX);
  });
}

function reportResize(target?: Element) {
  act(() => notifyResizeObservers(target));
}

function resizeScrollContainer(scrollWidth: number, clientWidth: number) {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(clientWidth);
  reportResize();
}

function layOutScrollPane({ scrollTop, scrollHeight }: { scrollTop: number; scrollHeight: number }) {
  vi.spyOn(Element.prototype, "scrollTop", "get").mockReturnValue(scrollTop);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(scrollHeight);
}

describe("ContributionGraph", () => {
  test("sizes the plot to 53 weeks, with no days, while the calendar is being read", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(plotWeekCountIn(container)).toBe("53");
    expect(cellsIn(container)).toHaveLength(0);
  });

  test("links to the profile from the caption while the calendar is being read", () => {
    useContributionCalendar.mockReturnValue(undefined);

    renderInRouterContext(<ContributionGraph />);

    expect(screen.getByRole("link").getAttribute("href")).toBe(GITHUB_PROFILE_URL);
    expect(screen.getByRole("link").closest("figcaption")).toBeTruthy();
  });

  test("does not expose the plot as an image while the calendar is being read", () => {
    useContributionCalendar.mockReturnValue(undefined);

    renderInRouterContext(<ContributionGraph />);

    expect(screen.queryByRole("img")).toBeNull();
  });

  test("renders the profile link when the calendar cannot be read", () => {
    useContributionCalendar.mockReturnValue(null);

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(screen.getByRole("link").getAttribute("href")).toBe(GITHUB_PROFILE_URL);
    expect(container.querySelector("figure")).toBeNull();
    expect([...container.children].map((child) => child.tagName)).toEqual(["P"]);
  });

  test("does not render the profile link when the calendar cannot be read and the `noFallbackLink` prop is set", () => {
    useContributionCalendar.mockReturnValue(null);

    const { container } = renderInRouterContext(<ContributionGraph noFallbackLink />);

    expect(container.childElementCount).toBe(0);
  });

  test("has the `data-feed-omit` attribute only when the `noFallbackLink` prop is set", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container } = renderInRouterContext(
      <>
        <ContributionGraph />
        <ContributionGraph noFallbackLink />
      </>,
    );
    const figures = [...container.querySelectorAll("figure")];

    expect(figures.map((figure) => figure.hasAttribute("data-feed-omit"))).toEqual([false, true]);
  });

  test("renders a cell for every day in the calendar", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(cellsIn(container)).toHaveLength(WEEKS.flat().length);
  });

  test("sizes the plot to the calendar's week count once the calendar is read", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(plotWeekCountIn(container)).toBe(String(WEEKS.length));
  });

  test("places each day in the grid row of its weekday, counting from Sunday", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);
    const rows = cellsIn(container).map((cell) => cell.style.gridRow);

    expect(rows.slice(0, 4)).toEqual(["4", "5", "6", "7"]);
    expect(rows.slice(4)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });

  test("formats the total in the caption in the browser's locale, marked with a `lang` attribute naming that locale", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("de-DE");
    useContributionCalendar.mockReturnValue(contributionCalendar({ total: 2850 }));

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(container.querySelector("figcaption")?.textContent).toBe(
      `2.850 contributions in the last year, as @${GITHUB_USERNAME}.`,
    );
    expect(screen.getByText("2.850").getAttribute("lang")).toBe("de-DE");
  });

  test("formats the month labels in the browser's locale, marked with a `lang` attribute naming that locale", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("fr-FR");
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);
    const axis = container.querySelector(`.${styles.axis}`);

    expect(axis?.textContent).toBe("janv.");
    expect(axis?.getAttribute("lang")).toBe("fr-FR");
  });

  test("spans each month label from its week to the last week", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);
    const label = container.querySelector<HTMLElement>(`.${styles.month}`);

    expect(label?.style.gridColumn).toBe(`1 / ${WEEKS.length + 1}`);
  });

  test("does not set a `lang` attribute on the total or the month labels when the browser's locale is in the document's language", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(container.querySelector("figure [lang]")).toBeNull();
  });

  test("renders the `<figcaption>` as the last child of the `<figure>`, with the profile link inside it", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);
    const figcaption = container.querySelector("figure > figcaption:last-child");

    expect(figcaption?.querySelector("a")?.getAttribute("href")).toBe(GITHUB_PROFILE_URL);
  });

  test("gives a day without contributions the lowest level and the busiest day the highest", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);
    const levels = cellsIn(container).map((cell) => cell.getAttribute("data-level"));

    expect(levels.at(0)).toBe("0");
    expect(levels.at(-1)).toBe(String(CONTRIBUTION_LEVEL_COUNT - 1));
  });

  test("hides the grid from the accessibility tree", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(cellsIn(container)[0]?.closest("[aria-hidden='true']")).toBeTruthy();
  });

  test("exposes the contribution graph as an image named `Contributions by day` and described by the caption", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    renderInRouterContext(<ContributionGraph />);

    expect(
      screen.getByRole("img", {
        name: "Contributions by day",
        description: `1,234 contributions in the last year, as @${GITHUB_USERNAME}.`,
      }),
    ).toBeTruthy();
  });

  test("makes the contribution graph focusable when its weeks overflow its width", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);

    renderInRouterContext(<ContributionGraph />);

    expect(screen.getByRole("img", { name: "Contributions by day" }).getAttribute("tabindex")).toBe("0");
  });

  test("does not make the contribution graph focusable when its weeks fit within its width", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);

    renderInRouterContext(<ContributionGraph />);

    expect(screen.getByRole("img", { name: "Contributions by day" }).hasAttribute("tabindex")).toBe(false);
  });

  test("makes the contribution graph focusable when a resize makes its weeks overflow its width", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());
    resizeScrollContainer(300, 300);

    renderInRouterContext(<ContributionGraph />);
    resizeScrollContainer(600, 300);

    expect(screen.getByRole("img", { name: "Contributions by day" }).getAttribute("tabindex")).toBe("0");
  });

  test("stops making the contribution graph focusable when a resize makes its weeks fit within its width", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());
    resizeScrollContainer(600, 300);

    renderInRouterContext(<ContributionGraph />);
    resizeScrollContainer(600, 600);

    expect(screen.getByRole("img", { name: "Contributions by day" }).hasAttribute("tabindex")).toBe(false);
  });

  test("sets the `--contribution-graph-reveal-start` custom property of the `<figure>` to `20%`", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(container.querySelector("figure")?.style.getPropertyValue("--contribution-graph-reveal-start")).toBe("20%");
  });

  test("sets the `--contribution-graph-reveal-end-max` custom property of the `<figure>` to the distance from its top to the end of the scroll pane's content, less the scroll pane's bottom scroll padding and 1px", () => {
    placeFigure(400);
    layOutScrollPane({ scrollTop: 300, scrollHeight: 1500 });
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(contributionGraphInScrollPaneContent());

    reportResize(container.querySelector("[data-scroll-pane-viewport]")!);

    expect(container.querySelector("figure")?.style.getPropertyValue("--contribution-graph-reveal-end-max")).toBe(
      `${1500 - SCROLL_PANE_SCROLL_PADDING_BOTTOM_PX - (300 + 400) - 1}px`,
    );
  });

  test("updates the `--contribution-graph-reveal-end-max` custom property of the `<figure>` when the scroll pane's content resizes", () => {
    placeFigure(400);
    layOutScrollPane({ scrollTop: 0, scrollHeight: 1500 });
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(contributionGraphInScrollPaneContent());

    reportResize(container.querySelector("article")!);
    layOutScrollPane({ scrollTop: 0, scrollHeight: 900 });
    reportResize(container.querySelector("article")!);

    expect(container.querySelector("figure")?.style.getPropertyValue("--contribution-graph-reveal-end-max")).toBe(
      `${900 - SCROLL_PANE_SCROLL_PADDING_BOTTOM_PX - 400 - 1}px`,
    );
  });

  test("sets the `--contribution-graph-reveal-end-max` custom property only when its value changes", () => {
    placeFigure(400);
    layOutScrollPane({ scrollTop: 0, scrollHeight: 1500 });
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(contributionGraphInScrollPaneContent());
    const figureStyle = container.querySelector("figure")!.style;
    const setProperty = vi.spyOn(figureStyle, "setProperty");

    reportResize(container.querySelector("article")!);
    reportResize(container.querySelector("article")!);

    expect(
      setProperty.mock.calls.filter(([property]) => property === "--contribution-graph-reveal-end-max"),
    ).toHaveLength(1);
  });

  test.each([
    ["the browser does not support view timelines", () => vi.stubGlobal("CSS", { supports: () => false })],
    ["reduced motion is preferred", () => (prefersReducedMotion.matches = true)],
  ])("leaves the `--contribution-graph-reveal-end-max` custom property unset when %s", (_, setUp) => {
    setUp();
    placeFigure(400);
    layOutScrollPane({ scrollTop: 0, scrollHeight: 1500 });
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(contributionGraphInScrollPaneContent());

    reportResize();

    expect(container.querySelector("figure")?.style.getPropertyValue("--contribution-graph-reveal-end-max")).toBe("");
  });

  test("leaves the `--contribution-graph-reveal-end-max` custom property unset outside a scroll pane", () => {
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(<ContributionGraph />);

    reportResize();

    expect(container.querySelector("figure")?.style.getPropertyValue("--contribution-graph-reveal-end-max")).toBe("");
  });

  test("does not set the `data-reveal-timeline` attribute while the calendar is being read", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container } = renderInRouterContext(<ContributionGraph />);

    expect(container.querySelector("figure")?.hasAttribute("data-reveal-timeline")).toBe(false);
  });

  test("leaves the `data-reveal-timeline` attribute unset while it measures the figure as the calendar arrives", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { rerender } = renderInRouterContext(contributionGraphInScrollPane());

    const revealTimelinesAtMeasurement: Array<string | null> = [];

    placeFigure(0, (figure) => revealTimelinesAtMeasurement.push(figure.getAttribute("data-reveal-timeline")));
    useContributionCalendar.mockReturnValue(contributionCalendar());
    rerender(contributionGraphInScrollPane());

    expect(revealTimelinesAtMeasurement).toEqual([null]);
  });

  test("sets the `data-reveal-timeline` attribute to `view` when less than 20% of the figure is in view as the calendar arrives", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container, rerender } = renderInRouterContext(contributionGraphInScrollPane());

    placeFigure(SCROLL_PANE_HEIGHT_PX - 0.1 * FIGURE_HEIGHT_PX);
    useContributionCalendar.mockReturnValue(contributionCalendar());
    rerender(contributionGraphInScrollPane());

    expect(container.querySelector("figure")?.getAttribute("data-reveal-timeline")).toBe("view");
  });

  test("sets the `data-reveal-timeline` attribute to `document` when 20% or more of the figure is in view as the calendar arrives", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container, rerender } = renderInRouterContext(contributionGraphInScrollPane());

    placeFigure(SCROLL_PANE_HEIGHT_PX - 0.2 * FIGURE_HEIGHT_PX);
    useContributionCalendar.mockReturnValue(contributionCalendar());
    rerender(contributionGraphInScrollPane());

    expect(container.querySelector("figure")?.getAttribute("data-reveal-timeline")).toBe("document");
  });

  test("sets the `data-reveal-timeline` attribute to `document` when the figure mounts in view with the calendar already read", () => {
    placeFigure(0);
    useContributionCalendar.mockReturnValue(contributionCalendar());

    const { container } = renderInRouterContext(contributionGraphInScrollPane());

    expect(container.querySelector("figure")?.getAttribute("data-reveal-timeline")).toBe("document");
  });

  test("sets the `data-reveal-timeline` attribute to `view` when the figure is within the viewport but below the scroll pane as the calendar arrives", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container, rerender } = renderInRouterContext(contributionGraphInScrollPane());

    placeFigure(SCROLL_PANE_HEIGHT_PX);
    useContributionCalendar.mockReturnValue(contributionCalendar());
    rerender(contributionGraphInScrollPane());

    expect(container.querySelector("figure")?.getAttribute("data-reveal-timeline")).toBe("view");
  });

  test("leaves the `data-reveal-timeline` attribute at `view` when the figure scrolls into view after the calendar arrives", () => {
    useContributionCalendar.mockReturnValue(undefined);

    const { container, rerender } = renderInRouterContext(contributionGraphInScrollPane());

    placeFigure(SCROLL_PANE_HEIGHT_PX);
    useContributionCalendar.mockReturnValue(contributionCalendar());
    rerender(contributionGraphInScrollPane());
    placeFigure(0);
    rerender(contributionGraphInScrollPane());

    expect(container.querySelector("figure")?.getAttribute("data-reveal-timeline")).toBe("view");
  });
});

describe("contribution-graph.module.css", () => {
  const stylesheet = postcss.parse(
    readFileSync(join(process.cwd(), "src/features/about/contribution-graph.module.css"), "utf8"),
  );
  const levelRules = () => {
    const rules: Array<Rule> = [];

    stylesheet.walkRules((rule) => {
      if (rule.selector.includes("[data-level=")) {
        rules.push(rule);
      }
    });

    return rules;
  };
  const everyLevelAbove0 = Array.from({ length: CONTRIBUTION_LEVEL_COUNT - 1 }, (_, index) => index + 1);

  test("names each contribution level above 0 once across the rule selectors, and omits level 0", () => {
    const levels = levelRules().flatMap((rule) =>
      [...rule.selector.matchAll(/\[data-level="(\d+)"\]/g)].map((match) => Number(match[1])),
    );
    expect(levels).toEqual(everyLevelAbove0);
  });

  test("renders each contribution level above 0 in `currentColor`", () => {
    // Levels must use `currentColor` to inherit the color set by the `forced-colors` query.
    const colors = levelRules().flatMap((rule) =>
      rule.nodes.flatMap((node) => {
        if (node.type === "decl" && /color|background/.test(node.prop)) {
          return [node.value];
        }

        if (node.type === "atrule" && node.name === "mixin") {
          return [node.params.split(/\s+/)[1] ?? "currentColor"]; // A `dither-*` mixin fills with `currentColor` by default.
        }

        return [];
      }),
    );
    expect(colors).toEqual(everyLevelAbove0.map(() => "currentColor"));
  });
});
