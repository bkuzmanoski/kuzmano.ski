import { useRouterState } from "@tanstack/react-router";

import { DESTINATION_ORDER } from "#/config/navigation.ts";
import type { DestinationId } from "#/config/navigation.ts";
import { AUTHOR_NAME, SITE_DESCRIPTION } from "#/config/site.ts";
import { DESTINATIONS } from "#/site/navigation.ts";
import { isRootPath } from "#/site/routes.ts";

import styles from "./site-index.module.css";

function destinationLink(id: DestinationId, isDescribed: boolean) {
  const { route, title, description } = DESTINATIONS[id];

  // A description that repeats the site description, which precedes the list at the root path, is omitted.
  return (
    <li key={id}>
      <a href={route}>{title}</a>
      {isDescribed && description && description !== SITE_DESCRIPTION && `: ${description}`}
    </li>
  );
}

/**
 * Provides a prerendered list of links so every destination is discoverable without hydration. Only the top-level
 * routes are listed; each collection's own document lists its entries, so a crawler reaches them one hop further in.
 * The list is visually hidden and inert.
 *
 * At the root path, the index is preceded by the author's name as the `<h1>` and the site description, and each link is
 * followed by its destination's description, as the root document has no entry and the client replaces it with the
 * initial window's route.
 */
export function SiteIndex() {
  const isAtRootPath = useRouterState({ select: (routerState) => isRootPath(routerState.location.pathname) });
  return (
    <div className={styles.siteIndex} inert>
      {isAtRootPath && (
        <>
          <h1>{AUTHOR_NAME}</h1>
          <p>{SITE_DESCRIPTION}</p>
        </>
      )}
      <nav>
        <ul>{DESTINATION_ORDER.map((id) => destinationLink(id, isAtRootPath))}</ul>
      </nav>
    </div>
  );
}
