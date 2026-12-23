import type { DateFormat } from "#/lib/datetime.ts";

import { SITE_LOCALE } from "./site.ts";

export const PAGES_DIRECTORY_NAME = "_pages";
export const DESTINATION_PAGE_SLUGS = ["about", "experience"] as const;

/** Pages omitted from the desktop and `Go` menu, and listed under `Optional` in `llms.txt`. */
export const SUPPLEMENTARY_PAGE_SLUGS = ["privacy"] as const;

export const PAGE_SLUGS = [...DESTINATION_PAGE_SLUGS, ...SUPPLEMENTARY_PAGE_SLUGS] as const;

export type DestinationPageSlug = (typeof DESTINATION_PAGE_SLUGS)[number];
export type SupplementaryPageSlug = (typeof SUPPLEMENTARY_PAGE_SLUGS)[number];
export type PageSlug = (typeof PAGE_SLUGS)[number];

interface CollectionMetadata {
  title: string;
  description: string;
}

export const COLLECTIONS = {
  work: {
    title: "Work",
    description: "Case studies in product design, software engineering, and technology consulting.",
  },
  notes: {
    title: "Notes",
    description: "Writing on UI design and software development for macOS, iOS, and the web.",
  },
} as const satisfies Record<string, CollectionMetadata>;

export type CollectionSegment = keyof typeof COLLECTIONS;

export const ENTRY_DATE_FORMAT: DateFormat = {
  locale: SITE_LOCALE,
  options: { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" },
};
export const EXPERIENCE_MONTH_FORMAT: DateFormat = {
  locale: SITE_LOCALE,
  options: { year: "numeric", month: "short", timeZone: "UTC" },
};
