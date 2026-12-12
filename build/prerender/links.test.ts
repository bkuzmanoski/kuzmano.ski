import { fromHtml } from "hast-util-from-html";
import { describe, expect, test } from "vitest";

import { SITE_URL } from "#/config/site.ts";

import { brokenLinkProblemsIn, documentLinksOf } from "./links.ts";

import type { DocumentLinks } from "./links.ts";

const EMITTED_FILE_PATHS = new Set([
  "/_headers",
  "/assets/app.js",
  "/media/image.png",
  "/collection/index.html",
  "/collection/entry/index.html",
  "/collection/feed.xml",
  "/collection/entry.md",
  "/page/index.html",
]);

// A document whose links and IDs are all outside the entry's body, unless `entryBody` names some.
const documentLinks = (
  hrefs: Array<string>,
  ids: Array<string> = [],
  entryBody: { hrefs?: Array<string>; ids?: Array<string> } = {},
): DocumentLinks => ({
  hrefs: [...hrefs, ...(entryBody.hrefs ?? [])],
  entryBodyHrefs: new Set(entryBody.hrefs),
  ids: new Set([...ids, ...(entryBody.ids ?? [])]),
  entryBodyIds: new Set(entryBody.ids),
});

// `/collection/entry` has `section` in its entry body and `menu-bar` outside it.
const ENTRY_DOCUMENT = documentLinks([], ["menu-bar"], { ids: ["section"] });

// Prerendered `/collection` linking with `hrefs` outside its entry body, beside `/collection/entry`.
const problemsFor = (...hrefs: Array<string>) =>
  brokenLinkProblemsIn(
    new Map([
      ["/collection", documentLinks(hrefs)],
      ["/collection/entry", ENTRY_DOCUMENT],
    ]),
    EMITTED_FILE_PATHS,
  );

// Prerendered `/collection` linking with `hrefs` in its entry body, beside `/collection/entry`.
const entryBodyProblemsFor = (...hrefs: Array<string>) =>
  brokenLinkProblemsIn(
    new Map([
      ["/collection", documentLinks([], [], { hrefs })],
      ["/collection/entry", ENTRY_DOCUMENT],
    ]),
    EMITTED_FILE_PATHS,
  );

describe("documentLinksOf", () => {
  test("returns the `href` attribute of each `<a>` and the ID of each element, in the document and in the entry's body", () => {
    const html = `
      <nav id="menu-bar"><a href="/collection">Collection</a></nav>
      <article>
        <div data-content-body>
          <h2 id="section">Section</h2>
          <a href="#section">Section</a>
        </div>
      </article>
      <link href="/stylesheet.css" rel="stylesheet">
    `;
    expect(documentLinksOf(fromHtml(html))).toEqual(
      documentLinks(["/collection"], ["menu-bar"], { hrefs: ["#section"], ids: ["section"] }),
    );
  });
});

describe("brokenLinkProblemsIn", () => {
  test("accepts a link to a prerendered document", () => {
    expect(problemsFor("/collection/entry")).toEqual([]);
  });

  test("accepts a link relative to the document", () => {
    expect(problemsFor("collection/entry", "./collection/entry#section")).toEqual([]);
  });

  test.each(["/collection/feed.xml", "/collection/entry.md", "/assets/app.js", "/media/image.png"])(
    "accepts a link to the emitted file `%s`",
    (href) => {
      expect(problemsFor(href)).toEqual([]);
    },
  );

  test("accepts an absolute link on this site's origin", () => {
    expect(problemsFor(`${SITE_URL}/collection/entry`)).toEqual([]);
  });

  test("returns a problem for an HTTP link on this site's host to a path that is not a prerendered document or an emitted file", () => {
    const { host } = new URL(SITE_URL);
    expect(problemsFor(`http://${host}/collection/missing-entry`)).toHaveLength(1);
  });

  test("returns a problem for a link to a path that is not a prerendered document or an emitted file, naming the document and the link", () => {
    expect(problemsFor("/collection/missing-entry?query")).toEqual([
      'Prerendered "/collection" links to "/collection/missing-entry?query", which is not a prerendered document or an emitted file.',
    ]);
  });

  test.each([
    "/collection/entry/",
    "/collection/entry.html",
    "/collection/entry/index.html",
    "/collection/entry/index",
    "/collection/feed.xml/",
  ])("returns a problem for `%s`, which is not the path of a prerendered document or an emitted file", (href) => {
    expect(problemsFor(href)).toHaveLength(1);
  });

  test("returns a problem for a link to a file that Cloudflare reads as configuration and does not serve", () => {
    expect(problemsFor("/_headers")).toHaveLength(1);
  });

  test("returns one problem for a link that a document renders more than once", () => {
    expect(problemsFor("/collection/missing-entry", "/collection/missing-entry")).toHaveLength(1);
  });

  test("accepts a fragment that the target document has an element for", () => {
    expect(problemsFor("/collection/entry#section", "/collection/entry#menu-bar")).toEqual([]);
  });

  test("accepts a fragment of a link in the entry's body that the target document's entry body has an element for", () => {
    expect(entryBodyProblemsFor("/collection/entry#section")).toEqual([]);
  });

  test("returns a problem for a fragment of a link in the entry's body that the target document has an element for only outside its entry body", () => {
    expect(entryBodyProblemsFor("/collection/entry#menu-bar")).toEqual([
      'Prerendered "/collection" links to "/collection/entry#menu-bar", but "/collection/entry" has no element with the ID "menu-bar" in its entry body.',
    ]);
  });

  test("accepts a percent-encoded fragment that decodes to an ID in the target document", () => {
    const documents = new Map([["/page", documentLinks(["#caf%C3%A9"], ["café"])]]);
    expect(brokenLinkProblemsIn(documents, EMITTED_FILE_PATHS)).toEqual([]);
  });

  test("returns a problem for a fragment that the target document has no element for, naming the ID", () => {
    expect(problemsFor("/collection/entry#missing-section")).toEqual([
      'Prerendered "/collection" links to "/collection/entry#missing-section", but "/collection/entry" has no element with the ID "missing-section".',
    ]);
  });

  test("returns a problem for a fragment-only link that the linking document has no element for", () => {
    expect(problemsFor("#section")).toEqual([
      'Prerendered "/collection" links to "#section", but "/collection" has no element with the ID "section".',
    ]);
  });

  test("ignores the fragment of a link to an emitted file", () => {
    expect(problemsFor("/collection/entry.md#section")).toEqual([]);
  });

  test("ignores an empty fragment", () => {
    expect(problemsFor("/collection/entry#")).toEqual([]);
  });

  test("ignores a link to another host", () => {
    expect(problemsFor("https://example.com/collection/missing-entry")).toEqual([]);
  });

  test("ignores a link with a scheme other than HTTP or HTTPS", () => {
    expect(problemsFor("mailto:name@example.com", `blob:${SITE_URL}/id`)).toEqual([]);
  });
});
