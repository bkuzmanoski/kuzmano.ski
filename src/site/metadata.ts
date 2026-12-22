// Imports only leaf modules because `/vite.config.ts` loads this module through `/build`.
import { FEATURE_ROUTE_SPECS } from "#/config/feature-routes.ts";
import type { FeatureRouteId } from "#/config/feature-routes.ts";
import { AUTHOR_NAME, OPEN_GRAPH_IMAGE, SITE_URL } from "#/config/site.ts";
import type { EntryBodyChunks } from "#/lib/content/catalog.ts";
import type { CoverImage } from "#/lib/content/media.ts";
import { isRootPath, markdownPath } from "#/lib/content/paths.ts";
import { FEED_MEDIA_TYPE, MARKDOWN_MEDIA_TYPE } from "#/lib/media-types.ts";

import { SITE_STRUCTURED_DATA, articleStructuredDataOf } from "./structured-data.ts";

import type { AlternateRepresentations } from "./alternate-representations.ts";

/** Alternate representations are advertised as `rel="alternate"` links and omitted when `null`. */
export interface DocumentMetadata extends Partial<AlternateRepresentations> {
  /** Document title without the site suffix added by `documentTitle`. */
  title: string;
  description: string;
  path: string;
  /** Open Graph type. Dated, authored entries are "article"; everything else is "website". */
  kind?: "website" | "article";
  /** ISO date of an "article", emitted in its structured data. */
  datePublished?: string;
  /** Linked so the entry's stylesheets apply to the first paint and its body is available to hydration. */
  bodyChunks?: EntryBodyChunks | null;
  /** Used as `og:image` in place of the site image. */
  coverImage?: CoverImage | null;
  noindex?: boolean;
}

export const canonicalUrl = (path: string) => `${SITE_URL}${path}`;

export const SITEMAP_PATH = "/sitemap.xml";
export const LLMS_TXT_FILE_NAME = "llms.txt";
export const LLMS_TXT_PATH = `/${LLMS_TXT_FILE_NAME}`;

/** Absolute, like the `describedby` link in the `<head>`. */
export const LLMS_TXT_LINK_HEADER = `<${canonicalUrl(LLMS_TXT_PATH)}>; rel="describedby"`;

export const documentTitle = (title: string) => `${title}—${AUTHOR_NAME}`;
export const markdownUrl = (path: string) => canonicalUrl(markdownPath(path));

/**
 * Builds the head tags for a document.
 *
 * `HeadContent` keys meta tags on `name ?? property` with deepest-match precedence, so a route overrides a root tag by
 * re-declaring it under the same key.
 */
export function documentHead({
  title,
  description,
  path,
  kind = "website",
  datePublished,
  bodyChunks,
  coverImage,
  markdownRepresentationPath,
  feed,
  noindex,
}: DocumentMetadata) {
  const url = canonicalUrl(path);
  const isRootDocument = isRootPath(path);
  const fullTitle = isRootDocument ? AUTHOR_NAME : documentTitle(title);
  const openGraphImage = coverImage ?? { src: OPEN_GRAPH_IMAGE, width: undefined, height: undefined };
  const openGraphImageUrl = canonicalUrl(openGraphImage.src);
  const structuredData = isRootDocument
    ? SITE_STRUCTURED_DATA
    : kind === "article" && datePublished
      ? articleStructuredDataOf({ headline: title, description, datePublished, url, image: openGraphImageUrl })
      : null;

  return {
    meta: [
      { title: fullTitle },
      ...(description ? [{ name: "description", content: description }] : []),
      ...(noindex ? [{ name: "robots", content: "noindex" }] : []),
      { property: "og:type", content: kind },
      { property: "og:site_name", content: AUTHOR_NAME },
      { property: "og:title", content: fullTitle },
      ...(description ? [{ property: "og:description", content: description }] : []),
      { property: "og:url", content: url },
      { property: "og:image", content: openGraphImageUrl },
      ...(openGraphImage.width && openGraphImage.height
        ? [
            { property: "og:image:width", content: String(openGraphImage.width) },
            { property: "og:image:height", content: String(openGraphImage.height) },
          ]
        : []),
      { name: "twitter:card", content: "summary" },
      ...(structuredData ? [{ "script:ld+json": structuredData }] : []),
    ],
    links: [
      { rel: "canonical", href: url },
      ...(bodyChunks?.stylesheetUrls ?? []).map((href) => ({
        rel: "stylesheet",
        href,
        precedence: "entry", // The React precedence for entry stylesheets, ensuring their rules follow and override the site's default styles after navigation.
      })),
      ...(bodyChunks?.moduleUrls ?? []).map((href) => ({
        rel: "modulepreload",
        href,
        // Match the router's script preload priority (`getScriptPreloadAttrs` in `@tanstack/router-core`). These
        // modules depend on those preloaded chunks, so prioritize first-paint fonts and stylesheets instead.
        fetchPriority: "low" as const,
      })),
      ...(markdownRepresentationPath
        ? [
            {
              rel: "alternate",
              type: MARKDOWN_MEDIA_TYPE,
              href: canonicalUrl(markdownRepresentationPath),
              title: "Markdown",
            },
          ]
        : []),
      ...(feed ? [{ rel: "alternate", type: FEED_MEDIA_TYPE, href: feed.path, title: feed.title }] : []),
      { rel: "describedby", href: canonicalUrl(LLMS_TXT_PATH) },
    ],
  };
}

/** Builds the head tags for a feature route without a backing document. */
export function featureRouteHead(id: FeatureRouteId) {
  const { route, title, description, isIndexed } = FEATURE_ROUTE_SPECS[id];
  return documentHead({ title, description, path: route, noindex: !isIndexed });
}
