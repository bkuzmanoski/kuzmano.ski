import { expect, test } from "vitest";

import { AUTHOR_NAME, OPEN_GRAPH_IMAGE, SITE_URL } from "#/config/site.ts";
import { fakeCoverImage } from "#/test-utils/collection.ts";

import { LLMS_TXT_PATH, canonicalUrl, documentHead } from "./metadata.ts";
import { SITE_STRUCTURED_DATA } from "./structured-data.ts";

import type { DocumentMetadata } from "./metadata.ts";

const DOCUMENT: DocumentMetadata = { title: "Title", description: "Description.", path: "/collection/entry" };

const structuredDataOf = (metadata: DocumentMetadata) =>
  documentHead(metadata).meta.flatMap((tag) => ("script:ld+json" in tag ? [tag["script:ld+json"]] : []));
const robotsTagOf = (metadata: DocumentMetadata) =>
  documentHead(metadata).meta.find((tag) => "name" in tag && tag.name === "robots");
const propertyContentsOf = (metadata: DocumentMetadata, property: string) =>
  documentHead(metadata)
    .meta.filter((tag) => "property" in tag && tag.property === property)
    .map((tag) => ("content" in tag ? tag.content : undefined));

test("a document marked noindex emits a noindex robots tag", () => {
  expect(robotsTagOf({ ...DOCUMENT, noindex: true })).toEqual({ name: "robots", content: "noindex" });
});

test("a document the site publishes does not emit a robots tag", () => {
  expect(robotsTagOf(DOCUMENT)).toBeUndefined();
  expect(robotsTagOf({ ...DOCUMENT, noindex: false })).toBeUndefined();
});

test("a document marked noindex still emits its canonical URL", () => {
  const { links } = documentHead({ ...DOCUMENT, noindex: true });
  expect(links).toContainEqual({ rel: "canonical", href: canonicalUrl(DOCUMENT.path) });
});

test("a document with a cover image emits it as the Open Graph image, with its dimensions", () => {
  const coverImage = fakeCoverImage("entry");
  const document = { ...DOCUMENT, coverImage };

  expect(propertyContentsOf(document, "og:image")).toEqual([canonicalUrl(coverImage.src)]);
  expect(propertyContentsOf(document, "og:image:width")).toEqual(["512"]);
  expect(propertyContentsOf(document, "og:image:height")).toEqual(["512"]);
});

test("a document without a cover image emits the site image, without dimensions", () => {
  expect(propertyContentsOf(DOCUMENT, "og:image")).toEqual([canonicalUrl(OPEN_GRAPH_IMAGE)]);
  expect(propertyContentsOf(DOCUMENT, "og:image:width")).toEqual([]);
  expect(propertyContentsOf(DOCUMENT, "og:image:height")).toEqual([]);
});

test("a document emits a `describedby` link to `/llms.txt`", () => {
  const { links } = documentHead(DOCUMENT);
  expect(links).toContainEqual({ rel: "describedby", href: canonicalUrl(LLMS_TXT_PATH) });
});

test("a document with body chunks links each of their stylesheets, at a precedence after the site's stylesheets, and preloads each of their modules at low priority", () => {
  const bodyChunks = {
    moduleUrls: ["/assets/entry.js", "/assets/entry.module.js"],
    stylesheetUrls: ["/assets/entry.css", "/assets/entry.module.css"],
  };
  const { links } = documentHead({ ...DOCUMENT, bodyChunks });

  expect(links.filter((link) => link.rel === "stylesheet" || link.rel === "modulepreload")).toEqual([
    { rel: "stylesheet", href: "/assets/entry.css", precedence: "entry" },
    { rel: "stylesheet", href: "/assets/entry.module.css", precedence: "entry" },
    { rel: "modulepreload", href: "/assets/entry.js", fetchPriority: "low" },
    { rel: "modulepreload", href: "/assets/entry.module.js", fetchPriority: "low" },
  ]);
});

test("a document without body chunks does not link a stylesheet or preload a module", () => {
  const { links } = documentHead({ ...DOCUMENT, bodyChunks: null });
  expect(links.filter((link) => link.rel === "stylesheet" || link.rel === "modulepreload")).toEqual([]);
});

test("the root document emits the site's structured data", () => {
  expect(structuredDataOf({ ...DOCUMENT, path: "/" })).toEqual([SITE_STRUCTURED_DATA]);
});

test("an article emits `Article` structured data with its headline, description, date, URL, Open Graph image, and author", () => {
  const coverImage = fakeCoverImage("entry");
  expect(structuredDataOf({ ...DOCUMENT, kind: "article", datePublished: "2026-07-19", coverImage })).toEqual([
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: DOCUMENT.title,
      description: DOCUMENT.description,
      datePublished: "2026-07-19",
      url: canonicalUrl(DOCUMENT.path),
      image: canonicalUrl(coverImage.src),
      author: { "@type": "Person", "@id": `${SITE_URL}/#person`, name: AUTHOR_NAME, url: SITE_URL },
    },
  ]);
});

test.each([
  ["a website document other than the root, even with a date", { ...DOCUMENT, datePublished: "2026-07-19" }],
  ["an article without a date", { ...DOCUMENT, kind: "article" as const }],
])("%s does not emit structured data", (_label, metadata) => {
  expect(structuredDataOf(metadata)).toEqual([]);
});

test("the root document's `Person` and an article's author share an `@id`", () => {
  const [siteStructuredData] = structuredDataOf({ ...DOCUMENT, path: "/" });
  const [articleStructuredData] = structuredDataOf({ ...DOCUMENT, kind: "article", datePublished: "2026-07-19" });
  const person = (siteStructuredData as { "@graph": Array<Record<string, unknown>> })["@graph"].find(
    (node) => node["@type"] === "Person",
  );

  expect(person?.["@id"]).toEqual(expect.any(String));
  expect(person?.["@id"]).toBe((articleStructuredData as { author: { "@id": string } }).author["@id"]);
});
