import { scrollIntoViewSilently } from "#/lib/audio/scroll.ts";
import { decodedUrlComponent } from "#/lib/link.ts";

/**
 * Scrolls to and focuses the element in `article` whose ID is `fragment`, and returns whether one exists. The build
 * fails on a link to a fragment that the target entry's article has no element for (see `brokenLinkProblemsIn` in
 * `build/prerender/links.ts`).
 */
export function revealFragmentTarget(article: Element, fragment: string): boolean {
  const id = decodedUrlComponent(fragment.startsWith("#") ? fragment.slice(1) : fragment); // Decode percent-encoded fragments so they match their IDs.

  if (!id) {
    return false;
  }

  const target = article.querySelector<HTMLElement>(`[id="${id.replace(/["\\]/g, "\\$&")}"]`); // Escape quotes and backslashes for the CSS attribute selector.

  if (!target) {
    return false;
  }

  target.focus({ preventScroll: true });
  scrollIntoViewSilently(target, {
    block: target.matches("[data-footnote], [data-footnote-reference]") ? "nearest" : "start",
  });

  return true;
}
