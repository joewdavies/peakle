// The ground around a summit as a block of land, drawn with plain WebGL.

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

/** x, y, z, then the normal, then metres above the sea. */
const FLOATS = 7;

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
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
    top: ((high - low) / UNIT_M) * stretch,
  };
}

/** Roughly where snow lies all year, in metres: high in the tropics. */
export const snowLine = (lat: number) =>
  5800 * Math.cos((lat * Math.PI) / 180) ** 1.7;

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute float metres;
uniform float angle;
uniform float middle;
uniform vec2 focal;
varying vec3 facing;
varying float height;
varying float flatness;
void main() {
  float c = cos(angle), s = sin(angle);
  mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  // Seen from 33 degrees above, 5 units away.
  mat3 tilt = mat3(1., 0., 0., 0., .839, .545, 0., -.545, .839);
  vec3 p = tilt * turn * (position - vec3(0., middle, 0.));
  facing = turn * normal;
  height = metres;
  flatness = normal.y;
  float away = 5. - p.z;
  // The near corner reaches lowest, so lift the picture to its middle.
  p.y += .05 * away;
  gl_Position = vec4(p.xy * focal, 2. * away - 7.5, away);
}`;

const FRAGMENT = `
precision highp float;
uniform float snow;
varying vec3 facing;
varying float height;
varying float flatness;
void main() {
  vec3 rock = vec3(.53, .49, .45);
  vec3 colour = mix(vec3(.42, .55, .34), rock, smoothstep(.45 * snow, .8 * snow, height));
  colour = mix(rock, colour, smoothstep(.55, .85, flatness));
  float lying = smoothstep(.9 * snow, 1.1 * snow, height) * smoothstep(.35, .6, flatness);
  colour = mix(colour, vec3(.96, .97, 1.), lying);
  if (height <= 0.) colour = vec3(.35, .58, .75);
  if (height < -1000.) colour = vec3(.45, .38, .32);
  float light = max(dot(normalize(facing), normalize(vec3(-.6, .6, .5))), 0.);
  gl_FragColor = vec4(colour * (.5 + .55 * light), 1.);
}`;

/** Draws at an angle in radians, if asked waiting until it is done. */
export type Draw = (angle: number, wait?: boolean) => void;

/** Null without WebGL. */
export function createTerrain(
  canvas: HTMLCanvasElement,
  heights: Int16Array,
  lat: number,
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

  const { vertices, indices, top } = buildMesh(heights);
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
  gl.uniform1f(uniform('middle'), (top - BASE) / 2);
  gl.enable(gl.DEPTH_TEST);
  const angleAt = uniform('angle');
  const focalAt = uniform('focal');

  return (angle, wait) => {
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    // As large as fits at any angle, whichever way the canvas is short.
    const focal = Math.min((3.2 * width) / height, 4);
    gl.uniform2f(focalAt, (focal * height) / width, focal);
    gl.uniform1f(angleAt, angle);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    if (wait) {
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    }
  };
}
