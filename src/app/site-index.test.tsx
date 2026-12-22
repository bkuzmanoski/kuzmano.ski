import { expect, test, vi } from "vitest";

import { DESTINATION_ORDER } from "#/config/navigation.ts";
import type { DestinationId } from "#/config/navigation.ts";
import { AUTHOR_NAME, SITE_DESCRIPTION } from "#/config/site.ts";
import { DESTINATIONS } from "#/site/navigation.ts";
import type * as navigationModule from "#/site/navigation.ts";
import { renderInRouterContext } from "#/test-utils/router-context.tsx";

import { SiteIndex } from "./site-index.tsx";

// The first destination uses the site description, the second has no description, and the rest have unique
// descriptions.
vi.mock("#/site/navigation.ts", async (importOriginal) => {
  const { DESTINATION_ORDER: order } = await import("#/config/navigation.ts");
  const { SITE_DESCRIPTION: siteDescription } = await import("#/config/site.ts");
  const { DESTINATIONS: destinations } = await importOriginal<typeof navigationModule>();

  return {
    DESTINATIONS: Object.fromEntries(
      order.map((id, index) => [
        id,
        { ...destinations[id], description: [siteDescription, ""][index] ?? `A description of ${id}.` },
      ]),
    ),
  };
});

const [SITE_DESCRIBED_ID, UNDESCRIBED_ID, DESCRIBED_ID] = DESTINATION_ORDER as [
  DestinationId,
  DestinationId,
  DestinationId,
];

const linkItemTextOf = (siteIndex: Element, route: string) =>
  siteIndex.querySelector(`a[href="${route}"]`)!.parentElement!.textContent;

const renderSiteIndexAt = (path: string) => renderInRouterContext(<SiteIndex />, path).container.firstElementChild!;

test("the site index has the `inert` attribute and links to the route of every destination", () => {
  const siteIndex = renderSiteIndexAt("/page");

  expect(siteIndex.hasAttribute("inert")).toBe(true);
  expect([...siteIndex.querySelectorAll("nav a")].map((link) => link.getAttribute("href"))).toEqual(
    DESTINATION_ORDER.map((id) => DESTINATIONS[id].route),
  );
});

test("at the root path, the site index renders the author's name as the `<h1>`, followed by the site description", () => {
  const siteIndex = renderSiteIndexAt("/");

  expect(siteIndex.querySelector("h1")?.textContent).toBe(AUTHOR_NAME);
  expect(siteIndex.querySelector("h1 + p")?.textContent).toBe(SITE_DESCRIPTION);
});

test("at the root path, the site index follows a link with its destination's description", () => {
  const { route, title } = DESTINATIONS[DESCRIBED_ID];
  expect(linkItemTextOf(renderSiteIndexAt("/"), route)).toBe(`${title}: A description of ${DESCRIBED_ID}.`);
});

test.each([
  ["repeats the site description", SITE_DESCRIBED_ID],
  ["is empty", UNDESCRIBED_ID],
])("at the root path, the site index omits a destination description that %s", (_label, id) => {
  const { route, title } = DESTINATIONS[id];
  expect(linkItemTextOf(renderSiteIndexAt("/"), route)).toBe(title);
});

test("on a non-root path, the site index omits the `<h1>`, the site description, and destination descriptions", () => {
  const siteIndex = renderSiteIndexAt("/page");
  const { route, title } = DESTINATIONS[DESCRIBED_ID];

  expect(siteIndex.querySelector("h1")).toBeNull();
  expect(siteIndex.querySelector("p")).toBeNull();
  expect(linkItemTextOf(siteIndex, route)).toBe(title);
});
