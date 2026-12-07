// Where each frame goes on the canvas, and what a point on it means on the
// globe. Pure, so the tests can find the screen position of a place.
import {
  geoAzimuthalEqualArea,
  geoContains,
  geoDistance,
  type GeoProjection,
} from 'd3-geo';
import type { FrameData, LatLon } from '../lib/types';

export const EARTH_KM = 6371.0088;
const PADDING = 8;
/** Share of the canvas an inset takes, beside or below the country. */
const INSET_SHARE = 0.36;
/** Width kept clear for the zoom buttons while playing, so they hide no land. */
export const BUTTON_GUTTER = 36;
/** Room above an inset's land for its name. */
const LABEL_HEIGHT = 18;
/** A finger or a coarse coastline may miss by this many pixels. */
export const TAP_SLACK = 6;

export type Box = { x: number; y: number; width: number; height: number };

export type Placed = {
  frame: FrameData;
  box: Box;
  /** Pixels per km. */
  scale: number;
  projection: GeoProjection;
};

function place(frame: FrameData, box: Box, top = 0): Placed {
  const [west, south, east, north] = frame.bounds;
  const width = box.width - 2 * PADDING;
  const height = box.height - 2 * PADDING - top;
  const scale = Math.min(width / (east - west), height / (north - south));
  const projection = geoAzimuthalEqualArea()
    .rotate([-frame.center[0], -frame.center[1]])
    .scale(scale * EARTH_KM)
    .translate([
      box.x + box.width / 2 - (scale * (west + east)) / 2,
      box.y + top + (box.height - top) / 2 + (scale * (south + north)) / 2,
    ])
    .precision(0.3);
  return { frame, box, scale, projection };
}

/**
 * The country alone, or with its inset beside or below it: whichever shows the
 * two larger. `width` is the room for land, without the buttons' gutter.
 */
export function arrange(
  frames: FrameData[],
  width: number,
  height: number,
): Placed[] {
  const [main, inset] = frames as [FrameData, FrameData?];
  if (!inset) return [place(main, { x: 0, y: 0, width, height })];

  const side = Math.round(width * INSET_SHARE);
  const foot = Math.round(height * INSET_SHARE);
  const beside = [
    place(main, { x: side, y: 0, width: width - side, height }),
    place(inset, { x: 0, y: 0, width: side, height }, LABEL_HEIGHT),
  ];
  const below = [
    place(main, { x: 0, y: 0, width, height: height - foot }),
    place(inset, { x: 0, y: height - foot, width, height: foot }, LABEL_HEIGHT),
  ];
  const score = ([a, b]: Placed[]) => a!.scale * b!.scale;
  return score(beside) >= score(below) ? beside : below;
}

/** Where on the canvas an image of the frame's whole extent belongs. */
export function imageBox({ frame, scale, projection }: Placed): Box {
  const [west, south, east, north] = frame.bounds;
  const [centreX, centreY] = projection(frame.center)!;
  return {
    x: centreX + scale * west,
    y: centreY - scale * north,
    width: scale * (east - west),
    height: scale * (north - south),
  };
}

const inBox = ([x, y]: [number, number], box: Box) =>
  x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

export type Located = LatLon & {
  placed: Placed;
  /** On land, within `slack` pixels. */
  onLand: boolean;
};

/** What a canvas point means; null in an empty corner of the globe. */
export function locate(
  layout: Placed[],
  point: [number, number],
  slack = TAP_SLACK,
): Located | null {
  const placed = layout.find((p) => inBox(point, p.box));
  if (!placed) return null;
  const at = placed.projection.invert!(point);
  if (!at) return null;

  const onLand = [
    [0, 0],
    ...Array.from({ length: 8 }, (_, i) => [
      slack * Math.cos((i * Math.PI) / 4),
      slack * Math.sin((i * Math.PI) / 4),
    ]),
  ].some(([dx, dy]) => {
    const near = placed.projection.invert!([point[0] + dx!, point[1] + dy!]);
    return near !== null && geoContains(placed.frame.outline, near);
  });
  return { lon: at[0], lat: at[1], placed, onLand };
}

/** The frame a place on the globe is drawn in. */
export function frameFor(layout: Placed[], { lat, lon }: LatLon): Placed {
  const beyond = ({ frame }: Placed) => {
    const [west, south, east, north] = frame.bounds;
    const radius = Math.hypot(east - west, north - south) / 2;
    return geoDistance(frame.center, [lon, lat]) * EARTH_KM - radius;
  };
  return layout.reduce((best, p) => (beyond(p) < beyond(best) ? p : best));
}

export function project(layout: Placed[], place: LatLon): [number, number] {
  return frameFor(layout, place).projection([place.lon, place.lat])!;
}
