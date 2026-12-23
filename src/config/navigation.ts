import type { CollectionSegment, DestinationPageSlug, SupplementaryPageSlug } from "./content.ts";

export type DestinationId = DestinationPageSlug | CollectionSegment | "contact";

/**
 * Destinations in display order, split into groups. Menus render a separator between groups; consumers that render a
 * flat list use `DESTINATION_ORDER`.
 */
export const DESTINATION_GROUPS = [
  ["about", "experience", "work"],
  ["notes"],
  ["contact"],
] as const satisfies ReadonlyArray<ReadonlyArray<DestinationId>>;

export const DESTINATION_ORDER: ReadonlyArray<DestinationId> = DESTINATION_GROUPS.flat();

export const INITIAL_WINDOW_ROUTE: `/${DestinationPageSlug}` = "/about";
export const PRIVACY_ROUTE: `/${SupplementaryPageSlug}` = "/privacy";
