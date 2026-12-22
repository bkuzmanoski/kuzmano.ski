import { createFileRoute } from "@tanstack/react-router";

import { SITE_DESCRIPTION, SITE_NAME } from "#/config/site.ts";
import { ROOT_MARKDOWN_PATH } from "#/site/markdown-negotiation.ts";
import { documentHead } from "#/site/metadata.ts";

export const Route = createFileRoute("/")({
  head: () =>
    documentHead({
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
      path: "/",
      markdownRepresentationPath: ROOT_MARKDOWN_PATH,
    }),
  component: () => null,
});
