// The ground around a summit as a block of land, drawn with plain WebGL.
import type { Surroundings } from '../lib/types';

/** The grid in public/data/terrain, as set in pipeline/config.yaml. */
export const SIZE = 128;
const WIDTH_M = 20_000;

/** The block is 2 wide, so this is how many metres one unit is. */
const UNIT_M = WIDTH_M / 2;
/** Relief is stretched towards this height, so low hills still show. */
const TALL = 0.6;
const MAX_STRETCH = 6;
/** How far the sides go below the lowest ground. */
const BASE = 0.12;
/** Marks the cut sides, which are no height at all. */
const SIDE = -9999;
/** The summit is the highest cell this near the middle: about 1 km. */
const NEAR = 6;

/** x, y, z, then the normal, then metres above the sea. */
const FLOATS = 7;

type Point = [x: number, y: number, z: number];

export function buildMesh(heights: Int16Array) {
  let low = Infinity;
  let high = -Infinity;
  for (const height of heights) {
    low = Math.min(low, height);
    high = Math.max(high, height);
  }
  const stretch = Math.min(
    MAX_STRETCH,
    Math.max(1, (TALL * UNIT_M) / (high - low)),
  );
  const last = SIZE - 1;
  const metres = (column: number, row: number) =>
    heights[
      Math.min(last, Math.max(0, row)) * SIZE +
        Math.min(last, Math.max(0, column))
    ]!;
  const across = (cell: number) => (cell / last) * 2 - 1;
  const up = (column: number, row: number) =>
    ((metres(column, row) - low) / UNIT_M) * stretch;

  const vertices: number[] = [];
  const indices: number[] = [];
  const square = (a: number, b: number, c: number, d: number) =>
    indices.push(a, b, c, c, b, d);

  for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
      const east = ((up(column + 1, row) - up(column - 1, row)) * last) / 4;
      const south = ((up(column, row + 1) - up(column, row - 1)) * last) / 4;
      const length = Math.hypot(east, 1, south);
      vertices.push(across(column), up(column, row), across(row));
      vertices.push(-east / length, 1 / length, -south / length);
      vertices.push(metres(column, row));
      if (row < last && column < last) {
        const at = row * SIZE + column;
        square(at, at + 1, at + SIZE, at + SIZE + 1);
      }
    }
  }

  const sides: [(i: number) => [number, number], number, number][] = [
    [(i) => [i, 0], 0, -1],
    [(i) => [i, last], 0, 1],
    [(i) => [0, i], -1, 0],
    [(i) => [last, i], 1, 0],
  ];
  for (const [cell, east, south] of sides) {
    for (let i = 0; i < SIZE; i++) {
      const [column, row] = cell(i);
      const at = vertices.length / FLOATS;
      for (const y of [up(column, row), -BASE]) {
        vertices.push(across(column), y, across(row), east, 0, south, SIDE);
      }
      if (i < last) square(at, at + 1, at + 2, at + 3);
    }
  }
  let peak: [number, number] = [SIZE / 2, SIZE / 2];
  for (let row = SIZE / 2 - NEAR; row < SIZE / 2 + NEAR; row++) {
    for (let column = SIZE / 2 - NEAR; column < SIZE / 2 + NEAR; column++) {
      if (metres(column, row) > metres(...peak)) peak = [column, row];
    }
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
    top: ((high - low) / UNIT_M) * stretch,
    /** The height of the block at x and z. */
    ground: (x: number, z: number) =>
      up(Math.round(((x + 1) / 2) * last), Math.round(((z + 1) / 2) * last)),
    /** Where the summit is, as x, y, z. */
    peak: [across(peak[0]), up(...peak), across(peak[1])] as Point,
  };
}

/** Roughly where snow lies all year, in metres: high in the tropics. */
export const snowLine = (lat: number) =>
  5800 * Math.cos((lat * Math.PI) / 180) ** 1.7;

/**
 * Where a point of the block goes in WebGL's clip space, seen from 33 degrees
 * above and 5 units away. `middle` is the height the block turns about.
 */
export function camera(angle: number, middle: number, aspect: number) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // As large as fits at any angle, whichever way the canvas is short.
  const focal = Math.min(3.2 * aspect, 4);
  return ([x, y, z]: Point): [number, number, number, number] => {
    const across = cos * x + sin * z;
    const near = cos * z - sin * x;
    const up = 0.839 * (y - middle) - 0.545 * near;
    const away = 5 - 0.545 * (y - middle) - 0.839 * near;
    // The near corner reaches lowest, so lift the picture to its middle.
    return [
      (across * focal) / aspect,
      (up + 0.05 * away) * focal,
      2 * away - 7.5,
      away,
    ];
  };
}

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute float metres;
uniform float angle;
uniform mat4 view;
varying vec3 facing;
varying float height;
varying float flatness;
varying vec2 place;
void main() {
  float c = cos(angle), s = sin(angle);
  mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  facing = turn * normal;
  height = metres;
  flatness = normal.y;
  place = position.xz * .5 + .5;
  gl_Position = view * vec4(position, 1.);
}`;

const FRAGMENT = `
precision highp float;
uniform float snow;
varying vec3 facing;
varying float height;
varying float flatness;
varying vec2 place;
uniform sampler2D drapery;
void main() {
  vec3 rock = vec3(.53, .49, .45);
  vec3 colour = mix(vec3(.42, .55, .34), rock, smoothstep(.45 * snow, .8 * snow, height));
  colour = mix(rock, colour, smoothstep(.55, .85, flatness));
  float lying = smoothstep(.9 * snow, 1.1 * snow, height) * smoothstep(.35, .6, flatness);
  colour = mix(colour, vec3(.96, .97, 1.), lying);
  if (height <= 0.) colour = vec3(.35, .58, .75);
  if (height < -1000.) colour = vec3(.45, .38, .32);
  float light = max(dot(normalize(facing), normalize(vec3(-.6, .6, .5))), 0.);
  colour *= .5 + .55 * light;
  if (height > -1000.) {
    vec4 drawn = texture2D(drapery, place);
    colour = colour * (1. - drawn.a) + drawn.rgb;
  }
  gl_FragColor = vec4(colour, 1.);
}`;

/** The angle is in radians; the zoom is about the summit, 1 showing it all. */
export type ModelView = { angle: number; zoom: number };

/** From 0 to 1 across and down the canvas, and whether land hides it. */
export type Spot = { x: number; y: number; hidden: boolean };

/**
 * Draws, if asked waiting until it is done. Returns where the summit and then
 * each place are.
 */
export type Draw = (view: ModelView, wait?: boolean) => Spot[];

/** The borders, to be laid over the ground: the picture covers the square. */
function drapery({ borders, disputed }: Surroundings) {
  const picture = document.createElement('canvas');
  picture.width = picture.height = 1024;
  const pen = picture.getContext('2d')!;
  const at = (value: number) => ((value + 1) / 2) * picture.width;
  pen.lineJoin = 'round';
  // Dashed, as on maps, or dotted where disputed, with a dark edge to show on snow and forest alike.
  for (const [colour, width] of [
    ['black', 13],
    ['yellow', 8],
  ] as const) {
    pen.strokeStyle = colour;
    pen.lineWidth = width;
    for (const [lines, dash] of [
      [borders, [30, 18]],
      [disputed, [8, 16]],
    ] as const) {
      pen.setLineDash(dash);
      for (const line of lines) {
        pen.beginPath();
        for (const [x, y] of line) pen.lineTo(at(x), at(y));
        pen.stroke();
      }
    }
  }
  return picture;
}

/** Null without WebGL. */
export function createTerrain(
  canvas: HTMLCanvasElement,
  heights: Int16Array,
  lat: number,
  around: Surroundings,
  places: Surroundings['places'][number]['at'][],
): Draw | null {
  const gl = canvas.getContext('webgl');
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const { vertices, indices, top, peak, ground } = buildMesh(heights);
  const spots: Point[] = [
    peak,
    ...places.map(([x, z]): Point => [x, ground(x, z), z]),
  ];
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [
    ['position', 3, 0],
    ['normal', 3, 3],
    ['metres', 1, 6],
  ] as const) {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
  }
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1f(uniform('snow'), snowLine(lat));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    drapery(around),
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.enable(gl.DEPTH_TEST);
  const angleAt = uniform('angle');
  const viewAt = uniform('view');

  /** Whether the ground comes between a point and the eye. */
  const behind = ([x, y, z]: Point, angle: number) => {
    const eye: Point = [
      -Math.sin(angle) * 5 * 0.839,
      (top - BASE) / 2 + 5 * 0.545,
      Math.cos(angle) * 5 * 0.839,
    ];
    // From just beyond the point itself to past the far side of the block.
    for (let step = 0.01; step < 0.6; step += 0.005) {
      const [a, b, c] = [x, y, z].map((v, i) => v + (eye[i]! - v) * step);
      if (Math.abs(a!) > 1 || Math.abs(c!) > 1) return false;
      if (ground(a!, c!) > b! + 0.01) return true;
    }
    return false;
  };

  return ({ angle, zoom }, wait) => {
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    const whole = camera(angle, (top - BASE) / 2, width / height);
    const [peakX, peakY, , peakAway] = whole(peak);
    const place = (point: Point) => {
      const [x, y, depth, away] = whole(point);
      const still = (1 - zoom) * away;
      return [
        x * zoom + (peakX / peakAway) * still,
        y * zoom + (peakY / peakAway) * still,
        depth,
        away,
      ] as const;
    };
    // The view is affine, so its matrix is where the origin and the axes go.
    const origin = place([0, 0, 0]);
    const axes = (
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ] as Point[]
    ).map((axis) => place(axis).map((value, i) => value - origin[i]!));
    gl.uniformMatrix4fv(viewAt, false, [...axes.flat(), ...origin]);
    gl.uniform1f(angleAt, angle);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    if (wait) {
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    }
    return spots.map((spot) => {
      const [x, y, , away] = place(spot);
      return {
        x: (1 + x / away) / 2,
        y: (1 - y / away) / 2,
        hidden: behind(spot, angle),
      };
    });
  };
}
