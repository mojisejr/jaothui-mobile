export type Point = { x: number; y: number };
export type Zoom = Point & { scale: number };
export type Viewport = { width: number; height: number; aspect: number };

export const fit: Zoom = { x: 0, y: 0, scale: 1 };

function bound(offset: number, image: number, frame: number) {
  "worklet";
  const limit = Math.max(0, (image - frame) / 2);
  return Math.max(-limit, Math.min(limit, offset));
}

// Coordinates are relative to the centre of the stationary gesture surface.
// Constrain the actual contained page, excluding the empty margins around it.
export function movePage(view: Viewport, start: Zoom, factor: number, from: Point, to: Point): Zoom {
  "worklet";
  const scale = Math.max(1, Math.min(6, start.scale * factor));
  if (scale === 1) return fit;
  const ratio = scale / start.scale;
  const width = Math.min(view.width, view.height * view.aspect);
  return {
    scale,
    x: bound(to.x + (start.x - from.x) * ratio, width * scale, view.width),
    y: bound(to.y + (start.y - from.y) * ratio, width / view.aspect * scale, view.height),
  };
}
