import { notFound, useParams } from "@tanstack/react-router";
import { ENTRY_COVER_IMAGES } from "virtual:entry-cover-images";

import displayFontUrl from "#/assets/fonts/Archivo-Variable.woff2?url";
import bitmapFontUrl from "#/assets/fonts/QuantaStrike12-Regular.woff2?url";
import bodyFontUrl from "#/assets/fonts/SourceSerif4-Variable-Opsz14-Subset.woff2?url";
import { isDraft } from "#/lib/content/frontmatter.ts";
import { preloadFont } from "#/lib/fonts.ts";

import { collectionAlternateRepresentationsOf, entryAlternateRepresentationsOf } from "./alternate-representations.ts";
import { pages } from "./catalog.ts";
import { documentHead } from "./metadata.ts";
import { resolveContent } from "./resolve-content.ts";
import { collectionRoute, entryRouteOf, isDeclaredPageSlug } from "./routes.ts";

import type { ContentIndex, Frontmatter } from "./catalog.ts";
import type { DocumentMetadata } from "./metadata.ts";

const CONTENT_PRELOADED_FONT_URLS: ReadonlyArray<string> = [displayFontUrl, bodyFontUrl, bitmapFontUrl];

function ContentRouteComponent() {
  const { segment = "", slug } = useParams({ strict: false });

  // A collection listing sets its text in `--font-ui`, which does not require a preload.
  if (resolveContent(segment, slug).kind !== "collection") {
    CONTENT_PRELOADED_FONT_URLS.forEach(preloadFont);
  }

  return null; // The window layer renders the content.
}

function entryDocumentMetadata(
  frontmatter: Frontmatter | null,
  data: Omit<DocumentMetadata, "title" | "description">,
): DocumentMetadata {
  if (!frontmatter) {
    throw notFound();
  }

  return {
    title: frontmatter.title,
    description: frontmatter.description,
    ...data,
  };
}

async function loadBodyBeforeServerRender(contentIndex: ContentIndex, slug: string) {
  if (import.meta.env.SSR) {
    await contentIndex.load(slug);
  }
}

export const contentRoute = {
  loader: async ({ params }: { params: { segment: string; slug?: string } }): Promise<DocumentMetadata> => {
    const content = resolveContent(params.segment, params.slug);

    switch (content.kind) {
      case "page":
      case "collectionEntry": {
        const entry = { ...content, collection: content.kind === "page" ? null : content.collection };
        const contentIndex: ContentIndex = entry.collection ?? pages;

        await loadBodyBeforeServerRender(contentIndex, entry.slug);

        return entryDocumentMetadata(entry.frontmatter, {
          path: entryRouteOf(entry),
          kind: entry.collection ? "article" : "website",
          datePublished: entry.collection ? entry.frontmatter?.date : undefined,
          bodyChunks: contentIndex.bodyChunksOf(entry.slug),
          coverImage: ENTRY_COVER_IMAGES[contentIndex.entryKeyOf(entry.slug)] ?? null,
          ...entryAlternateRepresentationsOf(entry),
          noindex: isDraft(entry.frontmatter) || (!entry.collection && !isDeclaredPageSlug(entry.slug)),
        });
      }

      case "collection":
        return {
          title: content.collection.title,
          description: content.collection.description,
          path: collectionRoute(params.segment),
          ...collectionAlternateRepresentationsOf(content.collection),
        };

      default:
        throw notFound(); // Not found, or a feature route that renders its own head tags.
    }
  },
  head: ({ loaderData }: { loaderData?: DocumentMetadata }) => (loaderData ? documentHead(loaderData) : {}),
  component: ContentRouteComponent,
};
