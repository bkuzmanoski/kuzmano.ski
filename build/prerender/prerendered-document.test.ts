import { expect, test, vi } from "vitest";

import { atomFeeds } from "../feeds/plugin.ts";
import { fromRoot } from "../paths.ts";
import { buildClientApp } from "../test-utils/plugin-hooks.ts";

import { internalLinks } from "./links.ts";
import { prerenderedDocumentPlugin } from "./prerendered-document.ts";
import { verifyPrerenderedDocument } from "./verify.ts";

test.each([
  ["`atomFeeds`", atomFeeds],
  ["`internalLinks`", internalLinks],
])(
  "the plugin that %s creates reports when its build step runs before prerendering captures a document",
  async (_label, createPlugin) => {
    const { plugin } = createPlugin();
    await expect(buildClientApp(plugin)).rejects.toThrow("`tanstackStart()`");
  },
);

test("passes the captured data keyed by route and the client output directory to the build step", async () => {
  const build = vi.fn().mockResolvedValue(undefined);
  const { plugin, captureDocument } = prerenderedDocumentPlugin({
    name: "test",
    readDocument: ({ html }) => html,
    build,
  });
  const html = '<nav aria-label="Main menu"></nav>';

  captureDocument(verifyPrerenderedDocument({ page: { path: "/" }, html }));
  await buildClientApp(plugin, fromRoot("dist"), "client");

  expect(build).toHaveBeenCalledWith(new Map([["/", html]]), fromRoot("dist/client"));
});
