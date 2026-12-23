import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { GITHUB_PROFILE_LINK_TEXT, GITHUB_PROFILE_URL, GITHUB_USERNAME, SITE_LOCALE } from "#/config/site.ts";
import { ContentLink } from "#/features/content/content-link.tsx";
import { SCROLL_PANE_VIEWPORT_SELECTOR } from "#/features/window-manager/scroll-pane.tsx";
import type { DateFormat } from "#/lib/datetime.ts";
import { intersectionOf, intersectionRatioOf, viewportSize } from "#/lib/geometry.ts";
import { busiestCountIn, contributionLevelOf, monthLabelsFor, weekdayOf } from "#/lib/github/contributions.ts";
import { useContributionCalendar } from "#/lib/github/use-contribution-calendar.ts";
import { useElementResize } from "#/lib/hooks/use-element-size.ts";
import { usePrefersReducedMotion } from "#/lib/hooks/use-prefers-reduced-motion.ts";
import { useDateFormat } from "#/lib/locale/use-date-format.ts";
import { useNumberFormat } from "#/lib/locale/use-number-format.ts";
import type { StyleWithVars } from "#/lib/style.ts";
import { languageAttributeInDocumentFor } from "#/site/language.ts";

import styles from "./contribution-graph.module.css";

// Typical week span of GitHub's calendar, used to size the graph while it loads.
const PENDING_CALENDAR_WEEK_COUNT = 53;

const MONTH_FORMAT: DateFormat = {
  locale: SITE_LOCALE,
  options: { month: "short", timeZone: "UTC" },
};
const REVEAL_START_VISIBLE_FRACTION = 0.2;
const REVEAL_END_ROUNDING_ALLOWANCE_PX = 1;
const REVEAL_END_MAX_PROPERTY = "--contribution-graph-reveal-end-max";

const VIEW_TIMELINE_CONDITION = "view-timeline: --contribution-graph block"; // Matches the `@supports` scroll-reveal rule.

type RevealTimeline = "document" | "view";

const doesOverflow = (scrollContainer: HTMLElement | null) =>
  scrollContainer !== null && scrollContainer.scrollWidth > scrollContainer.clientWidth;

function visibleFractionOf(figure: HTMLElement): number {
  const viewportRect = { x: 0, y: 0, ...viewportSize() };
  const paneRect = figure.closest(SCROLL_PANE_VIEWPORT_SELECTOR)?.getBoundingClientRect();
  const visibleRect = paneRect ? intersectionOf(paneRect, viewportRect) : viewportRect;

  return visibleRect ? intersectionRatioOf(figure.getBoundingClientRect(), visibleRect) : 0;
}

function reachableCoverOffsetOf(figure: HTMLElement, scrollPane: HTMLElement): number {
  const figureTopInContent =
    figure.getBoundingClientRect().top -
    scrollPane.getBoundingClientRect().top -
    scrollPane.clientTop +
    scrollPane.scrollTop;
  const scrollPaddingBottom = Number.parseFloat(getComputedStyle(scrollPane).scrollPaddingBottom) || 0;

  return scrollPane.scrollHeight - scrollPaddingBottom - figureTopInContent;
}

/**
 * The contribution calendar as a graph, or a GitHub profile link in its place when the calendar cannot be read.
 * `noFallbackLink` omits that link, along with the component's feed and Markdown representations.
 */
export function ContributionGraph({ noFallbackLink = false }: { noFallbackLink?: boolean }) {
  const captionId = useId();
  const contributionCalendar = useContributionCalendar();
  const monthFormat = useDateFormat(MONTH_FORMAT);
  const totalFormat = useNumberFormat(SITE_LOCALE);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [revealTimeline, setRevealTimeline] = useState<RevealTimeline>();
  const [isOverflowing, setIsOverflowing] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);

  const isCalendarPending = contributionCalendar === undefined;

  useLayoutEffect(() => setIsOverflowing(doesOverflow(scrollContainerRef.current)), [contributionCalendar]);

  useElementResize(scrollContainerRef, () => setIsOverflowing(doesOverflow(scrollContainerRef.current)));

  useLayoutEffect(() => {
    const figure = figureRef.current;

    // Measure before assigning a timeline as Safari transfers view-timeline animation progress to the document
    // timeline, revealing every week at once.
    if (!isCalendarPending && figure) {
      setRevealTimeline(visibleFractionOf(figure) >= REVEAL_START_VISIBLE_FRACTION ? "document" : "view");
    }
  }, [isCalendarPending]);

  useEffect(() => {
    const figure = figureRef.current;
    const scrollPane = figure?.closest<HTMLElement>(SCROLL_PANE_VIEWPORT_SELECTOR);

    if (!figure || !scrollPane || prefersReducedMotion || !CSS.supports(VIEW_TIMELINE_CONDITION)) {
      return;
    }

    const limitRevealEnd = () => {
      const revealEndMax = `${reachableCoverOffsetOf(figure, scrollPane) - REVEAL_END_ROUNDING_ALLOWANCE_PX}px`;

      if (figure.style.getPropertyValue(REVEAL_END_MAX_PROPERTY) !== revealEndMax) {
        figure.style.setProperty(REVEAL_END_MAX_PROPERTY, revealEndMax);
      }
    };
    const resizeObserver = new ResizeObserver(limitRevealEnd);

    resizeObserver.observe(scrollPane);

    for (const child of scrollPane.children) {
      resizeObserver.observe(child);
    }

    return () => resizeObserver.disconnect();
  }, [prefersReducedMotion]);

  if (contributionCalendar === null) {
    return noFallbackLink ? null : (
      <p>
        <ContentLink href={GITHUB_PROFILE_URL}>{GITHUB_PROFILE_LINK_TEXT}</ContentLink>
      </p>
    );
  }

  const weekCount = contributionCalendar?.weeks.length ?? PENDING_CALENDAR_WEEK_COUNT;
  const graphStyle: StyleWithVars = { "--contribution-graph-reveal-start": `${REVEAL_START_VISIBLE_FRACTION * 100}%` };
  const plotStyle: StyleWithVars = { "--contribution-graph-week-count": weekCount };
  const busiestCount = contributionCalendar ? busiestCountIn(contributionCalendar.weeks) : 0;
  const monthLabels = contributionCalendar ? monthLabelsFor(contributionCalendar.weeks, monthFormat) : [];

  return (
    <figure
      ref={figureRef}
      className={styles.graph}
      style={graphStyle}
      data-reveal-timeline={revealTimeline}
      data-feed-omit={noFallbackLink || undefined}
    >
      <div className={styles.scrollContainerFrame}>
        {/* A keyboard scrolls the year only through a focusable scroll container, which needs a role and a name. */}
        <div
          ref={scrollContainerRef}
          className={styles.scrollContainer}
          tabIndex={contributionCalendar && isOverflowing ? 0 : undefined}
          role={contributionCalendar ? "img" : undefined}
          aria-label={contributionCalendar ? "Contributions by day" : undefined}
          aria-describedby={contributionCalendar ? captionId : undefined}
        >
          <div className={styles.track}>
            <div className={styles.plot} style={plotStyle}>
              {contributionCalendar && (
                <div aria-hidden="true" className={styles.grid}>
                  <div className={styles.weeks}>
                    {contributionCalendar.weeks.map((week, weekIndex) => (
                      <div key={weekIndex} className={styles.week}>
                        {week.map(({ date, count }) => (
                          <span
                            key={date}
                            className={styles.day}
                            style={{ gridRow: weekdayOf(date) + 1 }}
                            data-level={contributionLevelOf(count, busiestCount)}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div aria-hidden="true" className={styles.axis} lang={languageAttributeInDocumentFor(monthFormat)}>
              {monthLabels.map(({ weekIndex, label }) => (
                <span
                  key={weekIndex}
                  className={styles.month}
                  style={{ gridColumn: `${weekIndex + 1} / ${weekCount + 1}` }}
                >
                  <span className={styles.monthLabel}>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <figcaption id={captionId}>
        {contributionCalendar && (
          <>
            <span lang={languageAttributeInDocumentFor(totalFormat)}>
              {totalFormat.format(contributionCalendar.total)}
            </span>{" "}
            contributions in the last year, as{" "}
          </>
        )}
        <ContentLink href={GITHUB_PROFILE_URL}>
          {contributionCalendar ? `@${GITHUB_USERNAME}` : GITHUB_PROFILE_LINK_TEXT}
        </ContentLink>
        {contributionCalendar && "."}
      </figcaption>
    </figure>
  );
}
