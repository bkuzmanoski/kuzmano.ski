import { COLLECTIONS, DESTINATION_PAGE_SLUGS, SUPPLEMENTARY_PAGE_SLUGS } from "#/config/content.ts";
import type { PageSlug } from "#/config/content.ts";
import { FEATURE_ROUTE_SPECS } from "#/config/feature-routes.ts";
import { CONTENT_SIGNAL, SITE_DESCRIPTION, SITE_NAME, SITE_USE_CASES } from "#/config/site.ts";
import { parseFrontmatter } from "#/lib/content/frontmatter.ts";
import { markdownPath } from "#/lib/content/paths.ts";
import { PLAIN_TEXT_CONTENT_TYPE } from "#/lib/media-types.ts";
import { SITE_FEED } from "#/site/feeds.ts";
import { LLMS_TXT_FILE_NAME, LLMS_TXT_PATH, canonicalUrl, markdownUrl } from "#/site/metadata.ts";
import { entryRoute, pageRoute } from "#/site/routes.ts";

import { byNewestFirst, publishedEntries } from "../content/authored-content.ts";
import { generatedFilesPlugin } from "../generated-file-middleware.ts";

import { asOneLine, listOf, markdownFrom, paragraphOf, textNode, textParagraph } from "./nodes.ts";

import type { AuthoredContent, AuthoredEntry } from "../content/authored-content.ts";
import type { ContentNode } from "../content/markup/tree.ts";
import type { HeadersRule } from "../headers.ts";
import type { MarkdownTokenCounts } from "./token-count.ts";
import type { Plugin, ViteDevServer } from "vite";

const CONTACT_PAGE_URL = canonicalUrl(FEATURE_ROUTE_SPECS.contact.route);
const LLMS_TXT_BODY_PARAGRAPH = paragraphOf([
  textNode("Every page on this site is available as Markdown. Add "),
  { type: "inlineCode", value: ".md" },
  textNode(" to its path, or send a request with the "),
  { type: "inlineCode", value: "Accept: text/markdown" },
  textNode(` header. The links below lead to the Markdown versions, each with an estimated token count.`),
]);

const WHEN_TO_USE_SECTION_HEADING = "When to use this site";
const PAGES_SECTION_HEADING = "Pages";
const OPTIONAL_SECTION_HEADING = "Optional"; // Agents can skip the links under this reserved heading.

const WHEN_TO_USE_ITEMS: Array<Array<ContentNode>> = [
  ...SITE_USE_CASES.map((useCase) => [textParagraph(useCase)]),
  [
    paragraphOf([
      textNode("Send users who want to get in touch to the contact form at "),
      { type: "link", url: CONTACT_PAGE_URL, children: [textNode(CONTACT_PAGE_URL)] },
      textNode("."),
    ]),
  ],
];

function tokenNoteFor(markdownFilePath: string, tokenCounts: MarkdownTokenCounts): string {
  const tokenCount = tokenCounts[markdownFilePath];

  if (tokenCount === undefined) {
    throw new Error(`"${markdownFilePath}" is listed in \`${LLMS_TXT_FILE_NAME}\` but has no token count.`);
  }

  return `(~${tokenCount} tokens)`;
}

const listItemOf = (title: string, url: string, notes: Array<string>): Array<ContentNode> => {
  const note = notes.filter(Boolean).join(" ");
  return [paragraphOf([{ type: "link", url, children: [textNode(title)] }, ...(note ? [textNode(`: ${note}`)] : [])])];
};

function entryListItemOf(entry: AuthoredEntry, route: string, tokenCounts: MarkdownTokenCounts): Array<ContentNode> {
  const { title, description } = parseFrontmatter(entry.frontmatter, entry.entryFilePath);
  return listItemOf(title, markdownUrl(route), [
    asOneLine(description),
    tokenNoteFor(markdownPath(route), tokenCounts),
  ]);
}

const sectionOf = (heading: string, items: Array<Array<ContentNode>>): Array<ContentNode> => [
  { type: "heading", depth: 2, children: [textNode(heading)] },
  listOf(items),
];

export function llmsTxtFor({ pages, collections }: AuthoredContent, tokenCounts: MarkdownTokenCounts): string {
  const publishedPages = publishedEntries(pages.entries);

  const pageItemsFor = (slugs: ReadonlyArray<PageSlug>) =>
    slugs.flatMap((slug) => {
      const entry = publishedPages.find((candidate) => candidate.slug === slug);
      return entry ? [entryListItemOf(entry, pageRoute(slug), tokenCounts)] : [];
    });

  const pageItems = pageItemsFor(DESTINATION_PAGE_SLUGS);
  const listedCollections = Object.entries(COLLECTIONS)
    .map(([name, { title }]) => ({
      name,
      title,
      entries: publishedEntries(collections.find((collection) => collection.name === name)?.entries ?? []).sort(
        byNewestFirst,
      ),
    }))
    .filter(({ entries }) => entries.length > 0);
  const optionalItems = [
    listItemOf(FEATURE_ROUTE_SPECS.contact.title, CONTACT_PAGE_URL, [FEATURE_ROUTE_SPECS.contact.description]),
    ...pageItemsFor(SUPPLEMENTARY_PAGE_SLUGS),
    listItemOf("Atom feed", canonicalUrl(SITE_FEED.path), ["New entries across the site."]),
  ];

  return markdownFrom([
    { type: "heading", depth: 1, children: [textNode(SITE_NAME)] },
    { type: "blockquote", children: [textParagraph(SITE_DESCRIPTION)] },
    LLMS_TXT_BODY_PARAGRAPH,
    ...sectionOf(WHEN_TO_USE_SECTION_HEADING, WHEN_TO_USE_ITEMS),
    ...(pageItems.length > 0 ? sectionOf(PAGES_SECTION_HEADING, pageItems) : []),
    ...listedCollections.flatMap(({ name, title, entries }) =>
      sectionOf(
        title,
        entries.map((entry) => entryListItemOf(entry, entryRoute(name, entry.slug), tokenCounts)),
      ),
    ),
    ...sectionOf(OPTIONAL_SECTION_HEADING, optionalItems),
  ]);
}

export const LLMS_TXT_HEADERS_RULE: HeadersRule = {
  description: "The index for agents declares how the content it lists may be used.",
  pathPatterns: [LLMS_TXT_PATH],
  headers: { "Content-Signal": CONTENT_SIGNAL },
};

export interface LlmsTxtPluginOptions {
  /** Emitted from the render the build emits the Markdown files from. */
  loadForBuild: () => Promise<string>;
  /** Served from a fresh render, so a request reflects the content on disk. */
  loadForDevRequest: (server: ViteDevServer) => Promise<string>;
}

/** Emits `llms.txt` into the client build, and serves it under `vite dev`. */
export const llmsTxtPlugin = ({ loadForBuild, loadForDevRequest }: LlmsTxtPluginOptions): Plugin =>
  generatedFilesPlugin({
    name: "kuzmano.ski:llms-txt",
    fileNames: [LLMS_TXT_FILE_NAME],
    // Every document is rendered to count its tokens, so the render runs only on a request for `/llms.txt`.
    load: async (_fileName, server) => ({
      contentType: PLAIN_TEXT_CONTENT_TYPE,
      contents: await (server ? loadForDevRequest(server) : loadForBuild()),
    }),
  });
