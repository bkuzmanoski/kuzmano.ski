import { RouterContextProvider, createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import { render } from "@testing-library/react";

import type { ReactElement } from "react";

// Shared empty router providing `<Link>` context without replacing the router or resetting link state across rerenders.
const contextRouter = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() });

/**
 * Renders `ui` in router context, for a component that contains links or reads the location without routing to a match.
 * The context is the testing library's `wrapper`, so `rerender` renders in the same context. With `path`, the context
 * is a router of its own, located at `path`.
 *
 * Note: Where a link leads is covered by the suites using `renderRoute` from `./router`, which mounts the real route
 * tree.
 */
export function renderInRouterContext(ui: ReactElement, path?: string) {
  const router =
    path === undefined
      ? contextRouter
      : createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: [path] }) });
  return render(ui, {
    wrapper: ({ children }) => <RouterContextProvider router={router}>{children}</RouterContextProvider>,
  });
}
