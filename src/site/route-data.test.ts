import { render } from "@testing-library/react";
import { createElement } from "react";
import { beforeEach, expect, test, vi } from "vitest";

import { PAGE_SLUGS } from "#/config/content.ts";
import { fakeCoverImage } from "#/test-utils/collection.ts";

import { collections, pages } from "./catalog.ts";
import { contentRoute } from "./route-data.ts";

import type * as tanstackRouter from "@tanstack/react-router";

const useParams = vi.hoisted(() => vi.fn());
const preloadFont = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof tanstackRouter>()),
  useParams,
}));
vi.mock("#/lib/fonts.ts", () => ({ preloadFont }));
vi.mock("./catalog.ts", async () => {
  const { PAGES_DIRECTORY_NAME: pagesDirectoryName, PAGE_SLUGS: slugs } = await import("#/config/content.ts");
  const { fakeCollection, fakeCollectionEntries, fakeContentIndex, fakeEntry } =
    await import("#/test-utils/collection.ts");
  const { siteCatalogMock } = await import("#/test-utils/catalog.ts");

  return siteCatalogMock({
    pages: fakeContentIndex(
      [fakeEntry(slugs[0]), fakeEntry("unlisted-page"), fakeEntry("draft-page", { draft: true })],
      pagesDirectoryName,
    ),
    collections: new Map([
      [
        "collection",
        fakeCollection([...fakeCollectionEntries("published"), fakeEntry("draft-entry", { draft: true })]),
      ],
    ]),
  });
});
vi.mock("virtual:entry-cover-images", async () => {
  const { PAGES_DIRECTORY_NAME: pagesDirectoryName, PAGE_SLUGS: slugs } = await import("#/config/content.ts");
  const collectionFakes = await import("#/test-utils/collection.ts");

  return {
    ENTRY_COVER_IMAGES: {
      [`${pagesDirectoryName}/${slugs[0]}`]: collectionFakes.fakeCoverImage(slugs[0]),
      "collection/published": collectionFakes.fakeCoverImage("published"),
    },
  };
});

beforeEach(() => {
  preloadFont.mockClear();
});

const DECLARED_PAGE_SLUG = PAGE_SLUGS[0];
const CONTENT_PRELOADED_FONT_FILE_NAMES = [
  "Archivo-Variable.woff2",
  "SourceSerif4-Variable-Opsz14-Subset.woff2",
  "QuantaStrike12-Regular.woff2",
];

const loadCollectionEntry = (slug: string) => contentRoute.loader({ params: { segment: "collection", slug } });

const loadSegment = (segment: string) => contentRoute.loader({ params: { segment } }); // Page or collection listing.

const preloadedFontFileNames = () =>
  preloadFont.mock.calls.map(([href]: Array<string>) => href?.split("/").at(-1)?.split("?")[0]);

test("a page exposes its cover image", async () => {
  expect((await loadSegment(DECLARED_PAGE_SLUG)).coverImage).toEqual(fakeCoverImage(DECLARED_PAGE_SLUG));
});

test("a page exposes its Markdown representation path", async () => {
  expect((await loadSegment(DECLARED_PAGE_SLUG)).markdownRepresentationPath).toBe(`/${DECLARED_PAGE_SLUG}.md`);
});

test("a page the site links to is indexable", async () => {
  expect((await loadSegment(DECLARED_PAGE_SLUG)).noindex).toBeFalsy();
});

test("a page the site does not link to is marked noindex", async () => {
  expect((await loadSegment("unlisted-page")).noindex).toBe(true);
});

test("an entry exposes its cover image, or `null` when it does not have one", async () => {
  expect((await loadCollectionEntry("published")).coverImage).toEqual(fakeCoverImage("published"));
  expect((await loadCollectionEntry("draft-entry")).coverImage).toBeNull();
});

test("an entry exposes its date as `datePublished`", async () => {
  const { date } = collections.get("collection")!.frontmatterOf("published")!;
  expect((await loadCollectionEntry("published")).datePublished).toBe(date);
});

test("a page does not expose `datePublished`", async () => {
  expect((await loadSegment(DECLARED_PAGE_SLUG)).datePublished).toBeUndefined();
});

test("an entry exposes its Markdown representation path", async () => {
  expect((await loadCollectionEntry("published")).markdownRepresentationPath).toBe("/collection/published.md");
});

test("an entry the site publishes is indexable", async () => {
  expect((await loadCollectionEntry("published")).noindex).toBeFalsy();
});

test("a draft entry is marked noindex", async () => {
  expect((await loadCollectionEntry("draft-entry")).noindex).toBe(true);
});

test("a collection listing exposes its Markdown representation path", async () => {
  expect((await loadSegment("collection")).markdownRepresentationPath).toBe("/collection.md");
});

test("a collection listing is indexable", async () => {
  expect((await loadSegment("collection")).noindex).toBeUndefined();
});

test.each([
  ["a page", { segment: DECLARED_PAGE_SLUG }],
  ["a collection entry", { segment: "collection", slug: "published" }],
])("the content route's component preloads the display, body, and bitmap fonts for %s", (_kind, params) => {
  useParams.mockReturnValue(params);
  render(createElement(contentRoute.component));
  expect(preloadedFontFileNames()).toEqual(CONTENT_PRELOADED_FONT_FILE_NAMES);
});

test("the content route's component does not preload a font for a collection listing", () => {
  useParams.mockReturnValue({ segment: "collection" });
  render(createElement(contentRoute.component));
  expect(preloadFont).not.toHaveBeenCalled();
});

test("an entry's route data does not include the URLs of the fonts its route preloads", async () => {
  expect(JSON.stringify(await loadCollectionEntry("published"))).not.toContain(".woff2");
});

test.each([
  ["a page", pages, () => loadSegment(DECLARED_PAGE_SLUG)],
  ["a collection entry", collections.get("collection")!, () => loadCollectionEntry("published")],
])("on the server, %s's route data resolves after its body has loaded", async (_kind, contentIndex, load) => {
  const loadBodyUnmocked = contentIndex.load.bind(contentIndex);

  let isBodyLoaded = false;

  vi.stubEnv("SSR", true);
  vi.spyOn(contentIndex, "load").mockImplementation(async (slug) => {
    await new Promise((resolve) => setTimeout(resolve));
    isBodyLoaded = true;
    return loadBodyUnmocked(slug);
  });
  await load();

  expect(isBodyLoaded).toBe(true);
});

test.each([
  ["a page", pages, () => loadSegment(DECLARED_PAGE_SLUG)],
  ["a collection entry", collections.get("collection")!, () => loadCollectionEntry("published")],
])("in the browser, %s's route data resolves without loading its body", async (_kind, contentIndex, load) => {
  const loadBody = vi.spyOn(contentIndex, "load");

  vi.stubEnv("SSR", false);
  await load();

  expect(loadBody).not.toHaveBeenCalled();
});
