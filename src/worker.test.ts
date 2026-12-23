import { beforeEach, describe, expect, test, vi } from "vitest";

import { CONTENT_SIGNAL, NOT_FOUND_DOCUMENT_TITLE } from "#/config/site.ts";
import { MARKDOWN_CONTENT_TYPE } from "#/lib/media-types.ts";
import { MARKDOWN_TOKEN_COUNT_HEADER, ROOT_MARKDOWN_PATH } from "#/site/markdown-negotiation.ts";
import { LLMS_TXT_LINK_HEADER, LLMS_TXT_PATH, SITEMAP_PATH, canonicalUrl } from "#/site/metadata.ts";

import type { AssetsBinding, WorkerEnv } from "cloudflare:workers";

const RENDERED_DOCUMENT = "<!DOCTYPE html><title>Rendered</title>";

const RENDERED_ACCEPT_HEADER = "x-rendered-accept"; // Echoes the `Accept` header received by the stubbed router.

const PAGE_TOKEN_COUNT = 607;
const COLLECTION_TOKEN_COUNT = 145;
const ROOT_TOKEN_COUNT = 98;
const STALE_TOKEN_COUNT = 42;

// The build emits a count for each Markdown file, so the paths in this map are also the documents that have a Markdown
// representation (see `/build/markdown/plugin.ts`).
vi.mock("virtual:markdown-token-counts", async () => {
  const { ROOT_MARKDOWN_PATH: rootMarkdownPath } = await import("#/site/markdown-negotiation.ts");
  return {
    MARKDOWN_TOKEN_COUNTS: {
      "/page.md": PAGE_TOKEN_COUNT,
      "/collection.md": COLLECTION_TOKEN_COUNT,
      [rootMarkdownPath]: ROOT_TOKEN_COUNT,
      "/stale.md": STALE_TOKEN_COUNT,
      "/missing-stale.md": STALE_TOKEN_COUNT,
    },
  };
});

// Records each path the stubbed router renders, and each path whose rendered document's stream was canceled.
const renders = vi.hoisted(() => ({ paths: [] as Array<string>, canceledPaths: [] as Array<string> }));

// Mirror the production handler's HTML-only behavior and expose the received Accept header for assertions. A path under
// `/missing` does not have a route, so it renders with a 404 status.
vi.mock("@tanstack/react-start/server", () => ({
  defaultStreamHandler: {},
  createStartHandler: () => (request: Request) => {
    const acceptHeader = request.headers.get("accept") ?? "";
    const { pathname } = new URL(request.url);

    renders.paths.push(pathname);

    if (!acceptHeader.includes("text/html")) {
      return Response.json(
        { error: "Only HTML requests are supported here" },
        { status: 500, headers: { [RENDERED_ACCEPT_HEADER]: acceptHeader } },
      );
    }

    const document = new Response(RENDERED_DOCUMENT, {
      status: pathname.startsWith("/missing") ? 404 : 200,
      headers: { "content-type": "text/html; charset=utf-8", [RENDERED_ACCEPT_HEADER]: acceptHeader },
    });
    const body = document.body!;
    const cancelBody = body.cancel.bind(body);

    body.cancel = (reason?: unknown) => {
      renders.canceledPaths.push(pathname);
      return cancelBody(reason);
    };

    return document;
  },
}));

const { default: worker, ...namedExports } = await import("./worker.ts");

const ORIGIN = "https://example.com";
const DOCUMENT = "<!DOCTYPE html><title>A title</title>";
const ROOT_MARKDOWN = `# Site

- [A title](https://example.com/page.md)
`;
const PAGE_MARKDOWN = `# A title

A Markdown representation.
`;
const COLLECTION_MARKDOWN = `# Collection

- [A title](/collection/entry.md) (2026-07-19)
`;
const FILES: Record<string, { body: string; contentType: string } | undefined> = {
  "/": { body: DOCUMENT, contentType: "text/html; charset=utf-8" },
  [ROOT_MARKDOWN_PATH]: { body: ROOT_MARKDOWN, contentType: "text/markdown" },
  "/page": { body: DOCUMENT, contentType: "text/html; charset=utf-8" },
  "/page.md": { body: PAGE_MARKDOWN, contentType: "text/markdown" },
  "/collection": { body: DOCUMENT, contentType: "text/html; charset=utf-8" },
  "/collection.md": { body: COLLECTION_MARKDOWN, contentType: "text/markdown" },
  "/collection/uncounted.md": { body: PAGE_MARKDOWN, contentType: "text/markdown" },
  "/feature": { body: DOCUMENT, contentType: "text/html; charset=utf-8" },
  "/stale": { body: DOCUMENT, contentType: "text/html; charset=utf-8" },
  "/media/image.webp": { body: "bytes", contentType: "image/webp" },
};

const PARTIAL_BODY_LENGTH = 8; // Bytes returned by the Asset Worker for the `Range` request below.

const PARTIAL_RANGE = `bytes=0-${PARTIAL_BODY_LENGTH - 1}`;

const etagOf = (path: string) => `"${path}"`;

let requestedPaths: Array<string> = [];

// Mimics the Asset Worker, redirecting trailing slashes and returning `304` for matching ETags.
const assets: AssetsBinding = {
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    const canonicalPath = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;

    requestedPaths.push(pathname);

    if (canonicalPath !== pathname) {
      return Promise.resolve(new Response(null, { status: 301, headers: { location: canonicalPath } }));
    }

    const file = FILES[pathname];

    if (!file) {
      return Promise.resolve(new Response(null, { status: 404 }));
    }

    if (request.headers.get("if-none-match") === etagOf(pathname)) {
      return Promise.resolve(new Response(null, { status: 304, headers: { etag: etagOf(pathname) } }));
    }

    if (request.headers.has("range")) {
      return Promise.resolve(
        new Response(file.body.slice(0, PARTIAL_BODY_LENGTH), {
          status: 206,
          headers: {
            "content-type": file.contentType,
            etag: etagOf(pathname),
            "content-range": `bytes 0-${PARTIAL_BODY_LENGTH - 1}/${file.body.length}`,
          },
        }),
      );
    }

    return Promise.resolve(
      new Response(file.body, { headers: { "content-type": file.contentType, etag: etagOf(pathname) } }),
    );
  },
};

const env = { ASSETS: assets } satisfies WorkerEnv;

const fetchPath = (
  path: string,
  {
    accept,
    method = "GET",
    ifNoneMatch,
    range,
  }: { accept?: string; method?: string; ifNoneMatch?: string; range?: string } = {},
) =>
  worker.fetch(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: {
        ...(accept === undefined ? {} : { accept }),
        ...(ifNoneMatch === undefined ? {} : { "if-none-match": ifNoneMatch }),
        ...(range === undefined ? {} : { range }),
      },
    }),
    env,
  );

beforeEach(() => {
  requestedPaths = [];
  renders.paths = [];
  renders.canceledPaths = [];
});

describe("handling a request that prefers Markdown", () => {
  test("returns the Markdown representation of the page named by its path", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown" });

    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    await expect(response.text()).resolves.toBe(PAGE_MARKDOWN);
  });

  test("returns the Markdown representation of the collection named by its path", async () => {
    const response = await fetchPath("/collection", { accept: "text/markdown" });

    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    await expect(response.text()).resolves.toBe(COLLECTION_MARKDOWN);
  });

  test("returns the Markdown representation of the root path", async () => {
    const response = await fetchPath("/", { accept: "text/markdown" });

    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    expect(response.headers.get("vary")).toBe("Accept");
    expect(response.headers.get(MARKDOWN_TOKEN_COUNT_HEADER)).toBe(String(ROOT_TOKEN_COUNT));
    await expect(response.text()).resolves.toBe(ROOT_MARKDOWN);
  });

  test("includes the token count the build recorded for the Markdown", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown" });
    expect(response.headers.get(MARKDOWN_TOKEN_COUNT_HEADER)).toBe(String(PAGE_TOKEN_COUNT));
  });

  test("includes the token count the build recorded when the request method is `HEAD`", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown", method: "HEAD" });
    expect(response.headers.get(MARKDOWN_TOKEN_COUNT_HEADER)).toBe(String(PAGE_TOKEN_COUNT));
  });

  test("sets the `Link` header to the `llms.txt` index", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown" });
    expect(response.headers.get("link")).toBe(LLMS_TXT_LINK_HEADER);
  });

  test("sets the `Vary` header to `Accept`", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown" });
    expect(response.headers.get("vary")).toBe("Accept");
  });

  test("sets the `Vary` header to `Accept` on a partial response to a `Range` request", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown", range: PARTIAL_RANGE });

    expect(response.status).toBe(206);
    expect(response.headers.get("vary")).toBe("Accept");
  });

  test("returns a 304 status code, and sets the `Vary` header to `Accept`, when the `If-None-Match` header matches the Markdown representation", async () => {
    const response = await fetchPath("/page", { accept: "text/markdown", ifNoneMatch: etagOf("/page.md") });

    expect(response.status).toBe(304);
    expect(response.headers.get("vary")).toBe("Accept");
  });

  test("reads only the Markdown representation when the `If-None-Match` header matches it", async () => {
    await fetchPath("/page", { accept: "text/markdown", ifNoneMatch: etagOf("/page.md") });
    expect(requestedPaths).toStrictEqual(["/page.md"]);
  });

  test("returns the HTML document when the build did not emit a Markdown representation for the path", async () => {
    const response = await fetchPath("/feature", { accept: "text/markdown" });

    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    await expect(response.text()).resolves.toBe(DOCUMENT);
  });

  test("does not set the `Vary` header when the build did not emit a Markdown representation for the path", async () => {
    const response = await fetchPath("/feature", { accept: "text/markdown" });
    expect(response.headers.get("vary")).toBeNull();
  });

  test("reads only the document when the build did not emit a Markdown representation for the path", async () => {
    await fetchPath("/feature", { accept: "text/markdown" });
    expect(requestedPaths).toStrictEqual(["/feature"]);
  });

  test("returns the HTML document, and sets the `Vary` header to `Accept`, when the build recorded a count for a Markdown file the Asset Worker does not have", async () => {
    const response = await fetchPath("/stale", { accept: "text/markdown" });

    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("vary")).toBe("Accept");
    await expect(response.text()).resolves.toBe(DOCUMENT);
  });

  test("redirects a path with a trailing slash to the path without one", async () => {
    const response = await fetchPath("/page/", { accept: "text/markdown" });

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("/page");
  });
});

describe("handling a request that does not prefer Markdown", () => {
  test("returns the HTML document", async () => {
    const response = await fetchPath("/page", { accept: "text/html,*/*;q=0.8" });

    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    await expect(response.text()).resolves.toBe(DOCUMENT);
  });

  test("returns the HTML document for the root path, and sets the `Vary` header to `Accept`", async () => {
    const response = await fetchPath("/", { accept: "text/html,*/*;q=0.8" });

    expect(response.headers.get("vary")).toBe("Accept");
    await expect(response.text()).resolves.toBe(DOCUMENT);
  });

  test("does not read the Markdown representation", async () => {
    await fetchPath("/page");
    expect(requestedPaths).toStrictEqual(["/page"]);
  });

  test("sets the `Vary` header to `Accept`", async () => {
    const response = await fetchPath("/page");
    expect(response.headers.get("vary")).toBe("Accept");
  });

  test("returns a media file with its own content type, and does not set the `Vary` header", async () => {
    const response = await fetchPath("/media/image.webp");

    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("vary")).toBeNull();
  });
});

describe("handling a request for a Markdown file by name", () => {
  test("returns the file with a Markdown content type", async () => {
    const response = await fetchPath("/page.md");

    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    await expect(response.text()).resolves.toBe(PAGE_MARKDOWN);
  });

  test("includes the token count the build recorded for the file", async () => {
    const response = await fetchPath("/page.md");
    expect(response.headers.get(MARKDOWN_TOKEN_COUNT_HEADER)).toBe(String(PAGE_TOKEN_COUNT));
  });

  test("returns the file with a Markdown content type, and omits the token count, when the build did not record one", async () => {
    const response = await fetchPath("/collection/uncounted.md");

    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    expect(response.headers.get(MARKDOWN_TOKEN_COUNT_HEADER)).toBeNull();
  });

  test("returns a partial response with a Markdown content type, and omits the token count, for a `Range` request", async () => {
    const response = await fetchPath("/page.md", { range: PARTIAL_RANGE });

    expect(response.status).toBe(206);
    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    expect(response.headers.get(MARKDOWN_TOKEN_COUNT_HEADER)).toBeNull();
    await expect(response.text()).resolves.toBe(PAGE_MARKDOWN.slice(0, PARTIAL_BODY_LENGTH));
  });

  test("does not set the `Vary` header", async () => {
    const response = await fetchPath("/page.md");
    expect(response.headers.get("vary")).toBeNull();
  });

  test("preserves the `ETag` sent by the Asset Worker", async () => {
    const response = await fetchPath("/page.md");
    expect(response.headers.get("etag")).toBe(etagOf("/page.md"));
  });

  test("returns a 304 status code when the `If-None-Match` header matches the file", async () => {
    const response = await fetchPath("/page.md", { ifNoneMatch: etagOf("/page.md") });
    expect(response.status).toBe(304);
  });
});

describe("handling a request the Asset Worker does not have a file for", () => {
  test("renders the route for a path without a file", async () => {
    const response = await fetchPath("/not-prerendered", { accept: "text/html" });

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe(RENDERED_DOCUMENT);
  });

  test("renders the route as HTML when a request for a path without a file prefers Markdown", async () => {
    const response = await fetchPath("/not-prerendered", { accept: "text/markdown" });

    expect(response.status).toBe(200);
    expect(response.headers.get(RENDERED_ACCEPT_HEADER)).toBe("text/html");
    await expect(response.text()).resolves.toBe(RENDERED_DOCUMENT);
  });

  test("forwards the request's `Accept` header when it does not prefer Markdown", async () => {
    const response = await fetchPath("/not-prerendered", { accept: "application/json, text/html" });
    expect(response.headers.get(RENDERED_ACCEPT_HEADER)).toBe("application/json, text/html");
  });

  test("does not set the `Vary` header on a rendered route", async () => {
    const response = await fetchPath("/not-prerendered", { accept: "application/json, text/html" });
    expect(response.headers.get("vary")).toBeNull();
  });
});

describe("responding to a path that does not exist", () => {
  test.each([
    ["a request for a document path that prefers Markdown", "/missing", "text/markdown"],
    ["a request for a Markdown file", "/missing.md", "text/html"],
  ])(
    "returns a 404 status code and Markdown that links to `llms.txt` and the sitemap for %s",
    async (_label, path, accept) => {
      const response = await fetchPath(path, { accept });
      const markdown = await response.text();

      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
      expect(markdown).toContain(`](${canonicalUrl(LLMS_TXT_PATH)})`);
      expect(markdown).toContain(`](${canonicalUrl(SITEMAP_PATH)})`);
    },
  );

  test("titles a Markdown 404 with the not-found document title", async () => {
    const response = await fetchPath("/missing", { accept: "text/markdown" });
    expect((await response.text()).startsWith(`# ${NOT_FOUND_DOCUMENT_TITLE}\n`)).toBe(true);
  });

  test("sets the `Link` header to the `llms.txt` index on a Markdown 404", async () => {
    const response = await fetchPath("/missing", { accept: "text/markdown" });
    expect(response.headers.get("link")).toBe(LLMS_TXT_LINK_HEADER);
  });

  test("returns a Markdown 404 without a body when the request method is `HEAD`", async () => {
    const response = await fetchPath("/missing", { accept: "text/markdown", method: "HEAD" });

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe(MARKDOWN_CONTENT_TYPE);
    expect(response.body).toBeNull();
  });

  test("cancels the stream of the rendered 404 document that a Markdown 404 replaces", async () => {
    await fetchPath("/missing", { accept: "text/markdown" });
    expect(renders.canceledPaths).toStrictEqual(["/missing"]);
  });

  test("does not render the route for a Markdown file that does not exist", async () => {
    await fetchPath("/missing.md", { accept: "text/markdown" });
    expect(renders.paths).toStrictEqual([]);
  });

  test("returns the rendered 404 document when the request does not prefer Markdown", async () => {
    const response = await fetchPath("/missing", { accept: "text/html" });

    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe(RENDERED_DOCUMENT);
  });

  test.each([
    ["Markdown 404", "/missing", "text/markdown"],
    ["HTML 404", "/missing", "text/html"],
    [
      "404 when the build recorded a count for a Markdown file that the Asset Worker does not have",
      "/missing-stale",
      "text/html",
    ],
  ])("sets the `Vary` header to `Accept` once on a document path's %s", async (_label, path, accept) => {
    const response = await fetchPath(path, { accept });
    expect(response.headers.get("vary")).toBe("Accept");
  });

  test("does not set the `Vary` header on a Markdown file's 404", async () => {
    const response = await fetchPath("/missing.md", { accept: "text/markdown" });
    expect(response.headers.get("vary")).toBeNull();
  });
});

describe("bypassing the Asset Worker", () => {
  test.each(["GET", "HEAD"])(
    "renders the route for a %s request to an API path, with its `Accept` header unchanged",
    async (method) => {
      const response = await fetchPath("/api/endpoint", { accept: "application/json, text/html", method });

      expect(response.headers.get(RENDERED_ACCEPT_HEADER)).toBe("application/json, text/html");
      expect(requestedPaths).toStrictEqual([]);
    },
  );

  test("renders the route for a method it does not serve", async () => {
    const response = await fetchPath("/api/endpoint", { accept: "text/html", method: "POST" });

    await expect(response.text()).resolves.toBe(RENDERED_DOCUMENT);
    expect(requestedPaths).toStrictEqual([]);
  });

  test("renders the route when the Worker runs without an assets binding", async () => {
    const response = await worker.fetch(new Request(`${ORIGIN}/page`, { headers: { accept: "text/html" } }));

    await expect(response.text()).resolves.toBe(RENDERED_DOCUMENT);
    expect(requestedPaths).toStrictEqual([]);
  });
});

test("the Worker entry exports the class of its Durable Object, and no other names", () => {
  expect(Object.keys(namedExports)).toEqual(["DailyCounter"]); // The runtime treats every other named export as a handler.
});

describe("the site's content signals", () => {
  test.each([
    ["a document", "/page", "text/html"],
    ["a Markdown representation", "/page", "text/markdown"],
    ["a Markdown file requested by name", "/page.md", undefined],
  ])("are declared on %s", async (_label, path, accept) => {
    const response = await fetchPath(path, accept === undefined ? {} : { accept });
    expect(response.headers.get("content-signal")).toBe(CONTENT_SIGNAL);
  });

  test.each([
    ["the rendered document for a path without a file", "/not-prerendered", "text/html"],
    ["the rendered 404 document for a path that does not exist", "/missing", "text/html"],
    ["the Markdown 404 for a path that does not exist", "/missing", "text/markdown"],
    ["the Markdown 404 for a Markdown file that does not exist", "/missing.md", undefined],
  ])("are declared on %s", async (_label, path, accept) => {
    const response = await fetchPath(path, accept === undefined ? {} : { accept });
    expect(response.headers.get("content-signal")).toBe(CONTENT_SIGNAL);
  });

  test("are not declared on a media file", async () => {
    const response = await fetchPath("/media/image.webp");
    expect(response.headers.get("content-signal")).toBeNull();
  });

  test("are not declared on an API response", async () => {
    const response = await fetchPath("/api/endpoint", { accept: "application/json", method: "POST" });
    expect(response.headers.get("content-signal")).toBeNull();
  });
});
