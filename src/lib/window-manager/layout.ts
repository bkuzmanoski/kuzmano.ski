import { clamp } from "../math.ts";

import { isUnmeasured } from "./window.ts";

import type { Rect, Size } from "../geometry.ts";
import type { WindowId, WindowLayout } from "./window.ts";

// Floors each half separately to match `.unplaced` in `/src/features/window-manager/window.module.css`, keeping window
// placement pixel-aligned.
const centeredOffset = (surfaceLength: number, windowLength: number): number =>
  Math.floor(surfaceLength / 2) - Math.floor(windowLength / 2);

/**
 * Centers a window at its default size, allowing it to extend beyond the surface.
 *
 * The default size is preserved so it can be restored when the surface grows. `createWindowPlacer` fits the window to
 * the surface on each render.
 */
export function defaultRect(layout: WindowLayout, surface: Size, id: WindowId): Rect {
  const { defaultSize } = layout.windows[id];

  if (isUnmeasured(surface)) {
    return { x: 0, y: 0, ...defaultSize };
  }

  return {
    x: centeredOffset(surface.width, defaultSize.width),
    y: centeredOffset(surface.height, defaultSize.height),
    ...defaultSize,
  };
}

export function fitContentHeight(geometry: Rect, surface: Size, height: number): Rect {
  const isCentered = !isUnmeasured(surface) && geometry.y === centeredOffset(surface.height, geometry.height);
  return { ...geometry, y: isCentered ? centeredOffset(surface.height, height) : geometry.y, height };
}

export type WindowPlacer = (geometry: Rect, surface: Size) => Rect;

export function createWindowPlacer(layout: WindowLayout): WindowPlacer {
  return function placeWindow(geometry, surface) {
    if (isUnmeasured(surface)) {
      return geometry;
    }

    const width = Math.min(geometry.width, Math.max(0, surface.width - 2 * layout.padding));
    const height = Math.min(geometry.height, Math.max(0, surface.height - 2 * layout.padding));

    return {
      x: clamp(geometry.x, layout.padding, surface.width - layout.padding - width),
      y: clamp(geometry.y, layout.padding, surface.height - layout.padding - height),
      width,
      height,
    };
  };
}

export type WindowResizer = (geometry: Rect, surface: Size, size: Size) => Rect;

export function createWindowResizer(layout: WindowLayout): WindowResizer {
  const placeWindow = createWindowPlacer(layout);

  return function resizeWindow(geometry, surface, size) {
    const placedGeometry = placeWindow(geometry, surface);

    return placeWindow(
      {
        ...placedGeometry,
        width: Math.max(layout.minSize.width, size.width),
        height: Math.max(layout.minSize.height, size.height),
      },
      surface,
    );
  };
}
