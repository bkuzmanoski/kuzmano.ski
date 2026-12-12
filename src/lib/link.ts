import { hasFileExtension } from "./content/paths.ts";

import type { MouseEvent as ReactMouseEvent } from "react";

/**
 * Whether a click on a link requires the browser's own handling of the href (e.g., opening in a new tab or window, or
 * downloading the resource).
 */
export function isBrowserHandledClick(event: ReactMouseEvent | MouseEvent): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

const PLACEHOLDER_ORIGIN = "https://placeholder.origin";

// Resolves `value` against a placeholder origin (matching browser `href` resolution), or returns `null` if invalid.
function resolvedAgainstSiteOrigin(value: string): URL | null {
  try {
    return new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
}

/**
 * Whether `value` is a path on this site: it starts with `/`, and resolving it against an origin produces a URL on that
 * origin.
 *
 * Resolving it also rejects the values a URL parser resolves to another host that a check of the first two characters
 * misses: `/\host`, and `//host` with a tab or a newline between the slashes, which the parser removes.
 */
export function isSitePath(value: string): boolean {
  return value.startsWith("/") && resolvedAgainstSiteOrigin(value)?.origin === PLACEHOLDER_ORIGIN;
}

/** Splits a site path (see `isSitePath`) into its URL-parsed `pathname`, `search`, and `hash`. */
export function sitePathPartsOf(sitePath: string): { pathname: string; search: string; hash: string } {
  const { pathname, search, hash } = new URL(sitePath, PLACEHOLDER_ORIGIN);
  return { pathname, search, hash };
}

/** Percent-decodes a path or fragment, preserving the original value for malformed escapes. */
export function decodedUrlComponent(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export type LinkDestination = "fragment" | "site" | "file" | "external" | "other";

export const WEB_PROTOCOLS = new Set(["http:", "https:"]);

export function linkDestinationOf(href: string): LinkDestination {
  if (href.startsWith("#")) {
    return "fragment";
  }

  if (isSitePath(href)) {
    return hasFileExtension(sitePathPartsOf(href).pathname) ? "file" : "site";
  }

  const url = resolvedAgainstSiteOrigin(href);

  return url !== null && WEB_PROTOCOLS.has(url.protocol) && url.origin !== PLACEHOLDER_ORIGIN ? "external" : "other";
}

/** Follows a link from code, for UI that defers activation past the original click. */
export function followLink(element: HTMLAnchorElement | null | undefined) {
  if (!element) {
    return;
  }

  element.dataset.following = "";

  try {
    element.click();
  } finally {
    delete element.dataset.following;
  }
}

/**
 * Whether the click being handled on an element originated from `followLink` rather than from the user. A handler that
 * suppresses the user's own clicks has to let this one through, or the deferred navigation never happens.
 */
export function isFollowingLink(element: HTMLElement): boolean {
  return element.dataset.following !== undefined;
}
