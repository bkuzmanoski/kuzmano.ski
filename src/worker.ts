import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import { MARKDOWN_TOKEN_COUNTS } from "virtual:markdown-token-counts";

import { API_PATH_PREFIX } from "#/api-routes.ts";
import { CONTENT_SIGNAL, NOT_FOUND_DOCUMENT_TITLE } from "#/config/site.ts";
import { HTML_MEDIA_TYPE, MARKDOWN_CONTENT_TYPE, MARKDOWN_MEDIA_TYPE } from "#/lib/media-types.ts";
import { ASSETS_BINDING } from "#/server/bindings.ts";
import {
  MARKDOWN_TOKEN_COUNT_HEADER,
  isMarkdownPath,
  markdownRepresentationPathFor,
  prefersMarkdown,
} from "#/site/markdown-negotiation.ts";
import { LLMS_TXT_LINK_HEADER, LLMS_TXT_PATH, SITEMAP_PATH, canonicalUrl } from "#/site/metadata.ts";

import type { AssetsBinding, WorkerEntry, WorkerEnv } from "cloudflare:workers";

const startFetch = createStartHandler(defaultStreamHandler);

const fetchAssetAt = (assets: AssetsBinding, request: Request, path: string) =>
  assets.fetch(new Request(new URL(path, request.url), request));

// Treats `304 Not Modified` as a file hit so conditional Markdown requests confirm their cached file instead of falling
// through to the rendered HTML document.
const isFileResponse = (file: Response) => file.ok || file.status === 304;

function asMarkdownResponse(file: Response, path: string): Response {
  if (file.status === 304) {
    return file;
  }

  const headers = new Headers(file.headers);
  const tokenCount = MARKDOWN_TOKEN_COUNTS[path];

  headers.set("content-type", MARKDOWN_CONTENT_TYPE);
  headers.set("link", LLMS_TXT_LINK_HEADER);

  if (tokenCount !== undefined && file.status === 200) {
    headers.set(MARKDOWN_TOKEN_COUNT_HEADER, String(tokenCount));
  }

  return new Response(file.body, { status: file.status, headers });
}

// Appends `Vary: Accept` so shared caches key responses by content negotiation, unless the response already varies on
// `Accept`.
function varyingOnAccept(response: Response): Response {
  const varyHeader = response.headers.get("vary") ?? "";

  if (varyHeader.split(",").some((headerName) => headerName.trim().toLowerCase() === "accept")) {
    return response;
  }

  const responseVaryingOnAccept = new Response(response.body, response);

  responseVaryingOnAccept.headers.append("vary", "Accept");

  return responseVaryingOnAccept;
}

// Links the indexes an agent can continue from, as a Markdown request for a missing page would otherwise receive the
// HTML document of the not-found alert.
const MARKDOWN_NOT_FOUND_BODY = `# ${NOT_FOUND_DOCUMENT_TITLE}

This page doesn’t exist. See [\`llms.txt\`](${canonicalUrl(LLMS_TXT_PATH)}) for Markdown links to every page on this site, or the [sitemap](${canonicalUrl(SITEMAP_PATH)}) for all URLs.
`;

function markdownNotFoundResponse(request: Request): Response {
  return new Response(request.method === "HEAD" ? null : MARKDOWN_NOT_FOUND_BODY, {
    status: 404,
    headers: { "content-type": MARKDOWN_CONTENT_TYPE, link: LLMS_TXT_LINK_HEADER },
  });
}

function asHtmlRequest(request: Request): Request {
  const headers = new Headers(request.headers);

  headers.set("accept", HTML_MEDIA_TYPE);

  return new Request(request, { headers });
}

// Renders the route for a path without a file. A 404 is Markdown for a request that prefers Markdown, and otherwise the
// rendered document. Either 404 depends on the `Accept` header.
async function fileOrRenderedDocument(file: Response, request: Request): Promise<Response> {
  if (file.status !== 404) {
    return file;
  }

  const isMarkdownRequest = prefersMarkdown(request.headers.get("accept"));
  const document = await startFetch(isMarkdownRequest ? asHtmlRequest(request) : request);

  if (document.status !== 404) {
    return document;
  }

  if (!isMarkdownRequest) {
    return varyingOnAccept(document);
  }

  await document.body?.cancel(); // Releases the server render's stream, which the Markdown 404 replaces.

  return varyingOnAccept(markdownNotFoundResponse(request));
}

function declaringContentSignal(response: Response): Response {
  const mediaType = response.headers.get("content-type") ?? "";

  if (![HTML_MEDIA_TYPE, MARKDOWN_MEDIA_TYPE].some((contentMediaType) => mediaType.startsWith(contentMediaType))) {
    return response;
  }

  const responseDeclaringContentSignal = new Response(response.body, response);

  responseDeclaringContentSignal.headers.set("content-signal", CONTENT_SIGNAL);

  return responseDeclaringContentSignal;
}

async function respondTo(request: Request, env?: WorkerEnv): Promise<Response> {
  const assets = env?.[ASSETS_BINDING];
  const { pathname } = new URL(request.url);

  // The Asset Worker has no file under an API path, so an API request goes straight to the router rather than first
  // costing a request to the Asset Worker.
  if (!assets || !["GET", "HEAD"].includes(request.method) || pathname.startsWith(API_PATH_PREFIX)) {
    return await startFetch(request);
  }

  if (isMarkdownPath(pathname)) {
    const markdown = await fetchAssetAt(assets, request, pathname);

    if (isFileResponse(markdown)) {
      return asMarkdownResponse(markdown, pathname);
    }

    // The router has no route for a path with a file extension, so a missing Markdown file is not rendered.
    return markdown.status === 404 ? markdownNotFoundResponse(request) : markdown;
  }

  const markdownRepresentationPath = markdownRepresentationPathFor(pathname);

  if (markdownRepresentationPath === null || MARKDOWN_TOKEN_COUNTS[markdownRepresentationPath] === undefined) {
    return await fileOrRenderedDocument(await assets.fetch(request), request);
  }

  if (prefersMarkdown(request.headers.get("accept"))) {
    const markdown = await fetchAssetAt(assets, request, markdownRepresentationPath);

    if (isFileResponse(markdown)) {
      return varyingOnAccept(asMarkdownResponse(markdown, markdownRepresentationPath));
    }
  }

  return varyingOnAccept(await fileOrRenderedDocument(await assets.fetch(request), request));
}

const worker: WorkerEntry = {
  fetch: async (request, env) => declaringContentSignal(await respondTo(request, env)),
};

export { DailyCounter } from "#/server/daily-counter.ts"; // The runtime creates the Durable Object from this export (see `exports` in `/wrangler.jsonc`).

export default worker;
