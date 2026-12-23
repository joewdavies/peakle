// Peakle's map on a canvas, in Trainle's colours: the sea, the land around, and
// the country on top with its shadow, hillshade and rivers.
import type { MapFrame } from '@joewdavies/minigame-kit';
import { geoPath } from 'd3-geo';
import { ringsPath, type Around } from './around';
import { imageBox, type Box, type Placed } from './layout';

export type Shape = {
  placed: Placed;
  outline: Path2D;
  rivers: Path2D;
  /** Where the hillshade goes. */
  image: Box;
  around?: { land: Path2D; lakes: Path2D };
};

export function shapesOf(layout: Placed[], around: Around[] | null): Shape[] {
  return layout.map((placed, i) => {
    const path = geoPath(placed.projection);
    const near = around?.[i];
    return {
      placed,
      outline: new Path2D(path(placed.frame.outline) ?? ''),
      rivers: new Path2D(path(placed.frame.rivers) ?? ''),
      image: imageBox(placed),
      around: near && {
        land: ringsPath(near.land, near.unit, placed),
        lakes: ringsPath(near.lakes, near.unit, placed),
      },
    };
  });
}

const NAMES = ['bg', 'sea', 'water', 'border', 'neighbours', 'shadow'] as const;
export type Colours = Record<(typeof NAMES)[number], string>;

export function readColours(element: Element): Colours {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    NAMES.map((name) => [
      name,
      style.getPropertyValue(`--mgk-map-${name}`).trim(),
    ]),
  ) as Colours;
}

type Look = {
  colours: Colours;
  /** Opacity of each clue. */
  rivers: number;
  relief: number;
  /** The hillshade of each frame, once loaded. */
  shades: (HTMLImageElement | undefined)[];
};

/** Room around an inset's panel. */
const PANEL = 2;

export function draw(
  context: CanvasRenderingContext2D,
  shapes: Shape[],
  { view, ratio, width, height }: MapFrame,
  { colours, rivers, relief, shades }: Look,
): void {
  // Until the surroundings have come there is no telling land from sea.
  context.fillStyle = shapes.some((s) => s.around) ? colours.sea : colours.bg;
  context.fillRect(0, 0, width, height);
  context.translate(view.x, view.y);
  context.scale(view.k, view.k);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  // Lines thicken slowly as you zoom in.
  const unit = Math.max(1, view.k) ** 0.4 / view.k;

  shapes.forEach((shape, i) => {
    const { frame, box } = shape.placed;
    context.save();
    if (frame.id === 'inset') {
      const panel = new Path2D();
      panel.roundRect(box.x + PANEL, box.y + PANEL, box.width - 2 * PANEL, box.height - 2 * PANEL, 4); // prettier-ignore
      context.fillStyle = shape.around ? colours.sea : colours.bg;
      context.fill(panel);
      context.strokeStyle = colours.border;
      context.lineWidth = 2 * unit;
      context.stroke(panel);
      context.clip(panel);
    }
    if (shape.around) {
      context.fillStyle = colours.bg;
      context.fill(shape.around.land, 'evenodd');
      context.strokeStyle = colours.neighbours;
      context.lineWidth = unit;
      context.stroke(shape.around.land);
      context.fillStyle = colours.sea;
      context.fill(shape.around.lakes, 'evenodd');
    }

    context.save();
    // Shadow offsets and blur are in canvas pixels, not the map's units.
    context.shadowColor = colours.shadow;
    context.shadowBlur = 14 * ratio;
    context.shadowOffsetY = 4 * ratio;
    context.fillStyle = colours.bg;
    context.fill(shape.outline);
    context.restore();

    context.save();
    context.clip(shape.outline);
    if (shape.around && rivers > 0) {
      // The country now covers its own lakes: they are part of the rivers clue.
      context.globalAlpha = rivers;
      context.fillStyle = colours.sea;
      context.fill(shape.around.lakes, 'evenodd');
      context.globalAlpha = 1;
    }
    const shade = shades[i];
    if (shade && relief > 0) {
      const { x, y, width: w, height: h } = shape.image;
      context.globalAlpha = relief;
      // Mid grey in the picture is flat ground, which hard light leaves alone.
      context.globalCompositeOperation = 'hard-light';
      context.drawImage(shade, x, y, w, h);
    }
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = rivers;
    context.strokeStyle = colours.water;
    context.lineWidth = 1.4 * unit;
    if (rivers > 0) context.stroke(shape.rivers);
    context.restore();

    context.strokeStyle = colours.border;
    context.lineWidth = unit;
    context.stroke(shape.outline);
    context.restore();
  });
}
