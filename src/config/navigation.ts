import { COLLECTIONS } from "./content.ts";
import { FEATURE_ROUTE_SPECS } from "./feature-routes.ts";

import type { CollectionSegment, PageSlug } from "./content.ts";

export type DestinationId = PageSlug | CollectionSegment | "contact";

export type DestinationSpec =
  | { type: "entry"; route: `/${PageSlug}` }
  | { type: "collection"; route: `/${CollectionSegment}`; title: string; description: string }
  | { type: "contact"; route: string; title: string; description: string };

export const DESTINATION_SPECS = {
  about: { type: "entry", route: "/about" },
  experience: { type: "entry", route: "/experience" },
  work: { type: "collection", route: "/work", ...COLLECTIONS.work },
  notes: { type: "collection", route: "/notes", ...COLLECTIONS.notes },
  contact: {
    type: "contact",
    route: FEATURE_ROUTE_SPECS.contact.route,
    title: FEATURE_ROUTE_SPECS.contact.title,
    description: FEATURE_ROUTE_SPECS.contact.description,
  },
} as const satisfies Record<DestinationId, DestinationSpec>;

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

export const INITIAL_WINDOW_ROUTE: string = DESTINATION_SPECS.about.route;
