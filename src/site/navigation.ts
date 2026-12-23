import { COLLECTIONS, DESTINATION_PAGE_SLUGS, SUPPLEMENTARY_PAGE_SLUGS } from "#/config/content.ts";
import type { CollectionSegment, DestinationPageSlug, PageSlug } from "#/config/content.ts";
import { FEATURE_ROUTE_SPECS } from "#/config/feature-routes.ts";
import type { DestinationId } from "#/config/navigation.ts";
import type { WindowId } from "#/lib/window-manager/window.ts";

import { pages } from "./catalog.ts";
import { collectionRoute, pageRoute } from "./routes.ts";

import type { Frontmatter } from "./catalog.ts";

export interface Destination {
  type: WindowId;
  route: string;
  title: string;
  /** Empty when page frontmatter is unavailable. */
  description: string;
}

// Returns `null` when a page's frontmatter fails to parse, as throwing here would tear down the desktop before the
// error boundary exists.
function frontmatterOf(slug: PageSlug): Frontmatter | null {
  try {
    return pages.frontmatterOf(slug);
  } catch {
    return null;
  }
}

function pageSummaryOf(slug: PageSlug): Omit<Destination, "type"> {
  const frontmatter = frontmatterOf(slug);
  return { route: pageRoute(slug), title: frontmatter?.title ?? slug, description: frontmatter?.description ?? "" };
}

const PAGE_DESTINATIONS = Object.fromEntries(
  DESTINATION_PAGE_SLUGS.map((slug) => [slug, { type: "entry", ...pageSummaryOf(slug) }]),
) as Record<DestinationPageSlug, Destination>;
const COLLECTION_DESTINATIONS = Object.fromEntries(
  (Object.keys(COLLECTIONS) as Array<CollectionSegment>).map((segment) => [
    segment,
    { type: "collection", route: collectionRoute(segment), ...COLLECTIONS[segment] },
  ]),
) as Record<CollectionSegment, Destination>;

export const DESTINATIONS: Record<DestinationId, Destination> = {
  ...PAGE_DESTINATIONS,
  ...COLLECTION_DESTINATIONS,
  contact: {
    type: "contact",
    route: FEATURE_ROUTE_SPECS.contact.route,
    title: FEATURE_ROUTE_SPECS.contact.title,
    description: FEATURE_ROUTE_SPECS.contact.description,
  },
};

/** Declared pages omitted from the desktop and `Go` menu, still listed in the site index. */
export const SUPPLEMENTARY_PAGES: ReadonlyArray<Omit<Destination, "type">> =
  SUPPLEMENTARY_PAGE_SLUGS.map(pageSummaryOf);
