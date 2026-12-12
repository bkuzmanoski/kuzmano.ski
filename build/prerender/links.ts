import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import { select, selectAll } from "hast-util-select";

import { WEB_PROTOCOLS, decodedUrlComponent } from "#/lib/link.ts";
import { canonicalUrl } from "#/site/metadata.ts";

import { HEADERS_FILE_NAME } from "../headers.ts";

import { prerenderedDocumentPlugin } from "./prerendered-document.ts";

import type { Element, Root } from "hast";

export interface DocumentLinks {
  /** `href` attribute of each `<a>`, as rendered. */
  hrefs: Array<string>;
  /** `href` attribute of each `<a>` in the entry's body, which `ContentLink` follows (see `entryBodyIds`). */
  entryBodyHrefs: Set<string>;
  /** ID of each element, which the browser and the router scroll to for a matching fragment. */
  ids: Set<string>;
  /** ID of each element in the entry's body, the only ones `revealFragmentTarget` scrolls to for a `ContentLink`. */
  entryBodyIds: Set<string>;
}

const idsIn = (tree: Element | Root) => new Set(selectAll("[id]", tree).map(({ properties }) => String(properties.id)));
const hrefsIn = (tree: Element | Root) => selectAll("a[href]", tree).map(({ properties }) => String(properties.href));

/**
 * Returns the `href` of every `<a>` and the ID of every element, in the document and in the entry's body (the element
 * with the `data-content-body` attribute, which is all that its `<article>` contains).
 */
export function documentLinksOf(tree: Root): DocumentLinks {
  const entryBody = select("[data-content-body]", tree);
  return {
    hrefs: hrefsIn(tree),
    entryBodyHrefs: new Set(entryBody ? hrefsIn(entryBody) : []),
    ids: idsIn(tree),
    entryBodyIds: entryBody ? idsIn(entryBody) : new Set(),
  };
}

/**
 * Resolves each distinct internal link, preserving its authored spelling for diagnostics. Links are internal if they
 * use HTTP or HTTPS and point to this site's host.
 */
export function internalLinksIn(hrefs: Array<string>, documentPath: string) {
  const documentUrl = new URL(canonicalUrl(documentPath));
  return [...new Set(hrefs)].flatMap((href) => {
    const url = URL.parse(href, documentUrl);

    // Checks the scheme as well as the host, as a blob URL can have the site's origin without pointing to a document on
    // the site.
    if (!url || !WEB_PROTOCOLS.has(url.protocol) || url.host !== documentUrl.host) {
      return [];
    }

    return [{ href, pathname: decodedUrlComponent(url.pathname), fragment: decodedUrlComponent(url.hash.slice(1)) }];
  });
}

// Cloudflare reads these files from the assets directory as configuration and does not serve them.
const CONFIGURATION_FILE_PATHS = new Set([`/${HEADERS_FILE_NAME}`, "/_redirects", "/.assetsignore"]);

// Whether a link to `pathname` reaches an emitted file. A prerendered document's HTML file does not count, as a link
// reaches the document by its route path.
const isLinkableFile = (pathname: string, emittedFilePaths: ReadonlySet<string>) =>
  emittedFilePaths.has(pathname) && !pathname.endsWith(".html") && !CONFIGURATION_FILE_PATHS.has(pathname);

/**
 * Reports internal links that target neither a prerendered route nor a linkable emitted file, and links whose fragment
 * does not match an ID in the target document. For links in an entry body, the ID must be in the target's entry body,
 * where `ContentLink` reveals it.
 *
 * Draft entries and redirect aliases (such as `/page/` or `/page.html`) are not prerendered routes. Links to other
 * hosts or with non-HTTP(S) schemes are ignored, as are fragments on links to files. Emitted HTML and Cloudflare
 * configuration files are not linkable files.
 *
 * `documents` is keyed by route path; `emittedFilePaths` contains the paths of all emitted files.
 */
export function brokenLinkProblemsIn(
  documents: ReadonlyMap<string, DocumentLinks>,
  emittedFilePaths: ReadonlySet<string>,
): Array<string> {
  return [...documents].flatMap(([documentPath, { hrefs, entryBodyHrefs }]) =>
    internalLinksIn(hrefs, documentPath).flatMap(({ href, pathname, fragment }) => {
      const targetDocument = documents.get(pathname);

      if (!targetDocument && isLinkableFile(pathname, emittedFilePaths)) {
        return [];
      }

      if (!targetDocument) {
        return [
          `Prerendered "${documentPath}" links to "${href}", which is not a prerendered document or an emitted file.`,
        ];
      }

      const isInEntryBody = entryBodyHrefs.has(href);

      if (fragment !== "" && !(isInEntryBody ? targetDocument.entryBodyIds : targetDocument.ids).has(fragment)) {
        return [
          `Prerendered "${documentPath}" links to "${href}", but "${pathname}" has no element with the ID "${fragment}"${isInEntryBody ? " in its entry body" : ""}.`,
        ];
      }

      return [];
    }),
  );
}

// Returns the root-relative URL paths of the files in the client build.
async function readEmittedFilePaths(outputDirectoryAbsolutePath: string): Promise<Set<string>> {
  const entries = await readdir(outputDirectoryAbsolutePath, { recursive: true, withFileTypes: true });

  return new Set(
    entries
      .filter((entry) => entry.isFile())
      .map(
        (entry) => `/${relative(outputDirectoryAbsolutePath, join(entry.parentPath, entry.name)).split(sep).join("/")}`,
      ),
  );
}

/** Checks links after every plugin that emits client files, so that a link to a feed resolves. */
export function internalLinks() {
  return prerenderedDocumentPlugin({
    name: "kuzmano.ski:internal-links",
    readDocument: ({ tree }) => documentLinksOf(tree),
    async build(documents, outputDirectoryAbsolutePath) {
      const problems = brokenLinkProblemsIn(documents, await readEmittedFilePaths(outputDirectoryAbsolutePath));

      if (problems.length > 0) {
        throw new Error(problems.join("\n"));
      }
    },
  });
}
