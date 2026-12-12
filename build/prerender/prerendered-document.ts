import { resolve } from "node:path";

import { CLIENT_ENVIRONMENT } from "../environments.ts";

import type { Root } from "hast";
import type { Plugin } from "vite";

/** The original HTML for feeds and the tree already parsed during verification. */
export interface PrerenderedDocument {
  path: string;
  html: string;
  tree: Root;
}

interface PrerenderedDocumentPluginOptions<T> extends Pick<Plugin, "name" | "configureServer"> {
  readDocument: (document: PrerenderedDocument) => T;
  build: (documents: ReadonlyMap<string, T>, outputDirectoryAbsolutePath: string) => Promise<void>;
}

/**
 * Collects route data during prerendering and passes it to the plugin's build step. Since TanStack Start uses a
 * `buildApp` handler with the same order, register these plugins after `tanstackStart()` in `vite.config.ts`.
 */
export function prerenderedDocumentPlugin<T>({ readDocument, build, ...options }: PrerenderedDocumentPluginOptions<T>) {
  const documents = new Map<string, T>();

  const captureDocument = (document: PrerenderedDocument) => {
    documents.set(document.path, readDocument(document));
  };

  const plugin: Plugin = {
    ...options,
    enforce: "post",
    buildApp: {
      order: "post",
      async handler(builder) {
        const client = builder.environments[CLIENT_ENVIRONMENT];

        if (!client) {
          return;
        }

        // The prerenderer captures at least `/`, so an empty map means this handler ran before prerendering.
        if (documents.size === 0) {
          throw new Error(
            `The \`${options.name}\` plugin ran before prerendering captured any document. List it after \`tanstackStart()\` in \`vite.config.ts\`.`,
          );
        }

        await build(documents, resolve(client.config.root, client.config.build.outDir));
      },
    },
  };

  return { plugin, captureDocument };
}
