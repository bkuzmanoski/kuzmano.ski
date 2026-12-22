// Imports only leaf modules because `/vite.config.ts` loads this module through `/build`.
import { isDraft } from "#/lib/content/frontmatter.ts";
import { hasFileExtension, markdownPath } from "#/lib/content/paths.ts";
import { HTML_MEDIA_TYPE, MARKDOWN_MEDIA_TYPE } from "#/lib/media-types.ts";

import { isRootPath } from "./routes.ts";

import type { Frontmatter } from "./catalog.ts";

// Content negotiation for the Markdown representation each document links as its `text/markdown` alternate.

export const MARKDOWN_TOKEN_COUNT_HEADER = "x-markdown-tokens";

/** Markdown representation of the root path, which has the contents of `llms.txt` as the root has no entry. */
export const ROOT_MARKDOWN_PATH = "/index.md";

const DEFAULT_QUALITY = 1;
const QUALITY_PARAMETER = /^q=(\d(?:\.\d{0,3})?)$/;
const TRAILING_SLASH = /.\/$/;

// Returns a media type's declared quality, or 0 when it is absent. Ignores wildcards so browsers' trailing `*/*` does
// not select `text/markdown`.
function qualityFor(mediaType: string, acceptHeader: string): number {
  let quality = 0;

  for (const mediaRange of acceptHeader.split(",")) {
    const [name, ...parameters] = mediaRange.split(";").map((part) => part.trim().toLowerCase());

    if (name !== mediaType) {
      continue;
    }

    const declaredQuality = parameters.map((parameter) => QUALITY_PARAMETER.exec(parameter)?.[1]).find(Boolean);

    quality = Math.max(quality, declaredQuality === undefined ? DEFAULT_QUALITY : Number(declaredQuality));
  }

  return quality;
}

export function prefersMarkdown(acceptHeader: string | null | undefined): boolean {
  if (!acceptHeader) {
    return false;
  }

  const markdownQuality = qualityFor(MARKDOWN_MEDIA_TYPE, acceptHeader);

  return markdownQuality > 0 && markdownQuality >= qualityFor(HTML_MEDIA_TYPE, acceptHeader);
}

export const hasMarkdownRepresentation = (frontmatter: Frontmatter | null) =>
  !isDraft(frontmatter) || import.meta.env.DEV;

export function markdownRepresentationPathFor(pathname: string): string | null {
  if (isRootPath(pathname)) {
    return ROOT_MARKDOWN_PATH;
  }

  if (TRAILING_SLASH.test(pathname) || hasFileExtension(pathname)) {
    return null;
  }

  return markdownPath(pathname);
}

export const isMarkdownPath = (pathname: string) => pathname.endsWith(".md");
