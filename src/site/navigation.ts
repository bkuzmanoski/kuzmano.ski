import { DESTINATION_ORDER, DESTINATION_SPECS } from "#/config/navigation.ts";
import type { DestinationId, DestinationSpec } from "#/config/navigation.ts";
import type { WindowId } from "#/lib/window-manager/window.ts";

import { pages } from "./catalog.ts";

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
function frontmatterOf(id: DestinationId): Frontmatter | null {
  try {
    return pages.frontmatterOf(id);
  } catch {
    return null;
  }
}

function destinationOf(id: DestinationId, spec: DestinationSpec): Destination {
  if (spec.type !== "entry") {
    return { type: spec.type, route: spec.route, title: spec.title, description: spec.description };
  }

  const frontmatter = frontmatterOf(id);

  return {
    type: spec.type,
    route: spec.route,
    title: frontmatter?.title ?? id,
    description: frontmatter?.description ?? "",
  };
}

export const DESTINATIONS = Object.fromEntries(
  DESTINATION_ORDER.map((id) => [id, destinationOf(id, DESTINATION_SPECS[id])]),
) as Record<DestinationId, Destination>;
