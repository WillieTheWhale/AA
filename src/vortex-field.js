// Adapted from Arlan Marat's MIT-licensed vortex-field.ts.
import { WEIGHT_BOLD, WEIGHT_REGULAR } from "./glyph-atlas.js";

const TWIST_RATE = 0.1;
const CORE_FLOOR = 0.1;
const FORMATION_SEC = 2.9;
const STENCIL_HALO = 4;
const FIELD_EXTENT = 1;
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const mix = (a, b, amount) => a * (1 - amount) + b * amount;
const easeOutQuad = (value) => value * (2 - value);

const hash = (x, y) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export function makeTarget(rows) {
  const width = Math.max(...rows.map((row) => row.length));
  const padded = rows.map((row) => row.padEnd(width, " "));
  const stencil = padded.map((line) =>
    Array.from({ length: width }, (_, x) => {
      const isInk = (position) => position >= 0 && position < width && line[position] !== " ";
      if (isInk(x) || isInk(x - 1) || isInk(x + 1)) return true;
      let left = false;
      let right = false;
      for (let distance = 1; distance <= STENCIL_HALO; distance += 1) {
        left ||= isInk(x - distance);
        right ||= isInk(x + distance);
      }
      return left && right;
    }),
  );
  return { rows: padded, stencil, width };
}

export function makeBuffers(maxCells) {
  return {
    bounds: new Float32Array(maxCells * 4),
    glyphUvs: new Float32Array(maxCells * 4),
    colors: new Float32Array(maxCells * 4),
  };
}

function rampAt(stops, value) {
  const wrapped = value - Math.floor(value);
  const segment = wrapped * stops.length;
  const index = Math.floor(segment) % stops.length;
  const next = (index + 1) % stops.length;
  const amount = segment - Math.floor(segment);
  return stops[index].map((channel, channelIndex) => mix(channel, stops[next][channelIndex], amount));
}

function pushCell(buffers, atlas, glyphSlot, x, baseline, color, alpha, state) {
  if (alpha <= 0) return;
  const offset = state.count * 4;
  const uv = atlas.uvs[glyphSlot];
  buffers.bounds.set([x - atlas.pad, baseline - atlas.baseline, x - atlas.pad + atlas.cellW, baseline - atlas.baseline + atlas.cellH], offset);
  buffers.glyphUvs.set(uv, offset);
  buffers.colors.set([...color, alpha], offset);
  state.count += 1;
}

export function composeField({ grid, atlas, buffers, source, target, elapsed, colors, logo, slotOf, pointer, pulse }) {
  const spin = elapsed * 0.001;
  const formation = easeOutQuad(clamp01(spin / FORMATION_SEC));
  const state = { count: 0 };
  const halfWidth = (grid.cols * atlas.advance) / 2;
  const halfHeight = (grid.rows * grid.inkSize) / 2;

  for (let row = 0; row < grid.rows; row += 1) {
    const y = (1 - (row * 2) / grid.rows) * FIELD_EXTENT;
    const baseline = grid.vOffset + row * grid.inkSize;
    const screenY = ((row + 0.5) / grid.rows) * 2 - 1;

    for (let col = 0; col < grid.cols; col += 1) {
      const x = ((col * 2) / grid.cols - 1) * FIELD_EXTENT;
      const screenX = ((col + 0.5) / grid.cols) * 2 - 1;
      const distance = Math.hypot(x, y);
      const twist = (spin * TWIST_RATE) / Math.max(CORE_FLOOR, distance);
      const sine = Math.sin(twist);
      const cosine = Math.cos(twist);
      const rotatedX = x * cosine + y * sine;
      const rotatedY = x * sine - y * cosine;
      const sourceCol = Math.floor(((rotatedX + 1) / 2) * grid.cols);
      const sourceRow = Math.floor(((rotatedY + 1) / 2) * grid.rows);
      const sourceLine = source[((sourceRow % source.length) + source.length) % source.length] || "";
      let character = sourceCol >= 0 && sourceCol < sourceLine.length ? sourceLine[sourceCol] : " ";
      let resolved = " ";
      const targetX = col - grid.targetX;
      const targetY = row - grid.targetY;
      const inTarget = targetX >= 0 && targetX < target.width && targetY >= 0 && targetY < target.rows.length;
      const inLogo = inTarget && target.stencil[targetY]?.[targetX];

      if (inLogo) {
        const targetCharacter = target.rows[targetY][targetX];
        if (targetCharacter && targetCharacter !== " ") {
          character = String.fromCharCode(Math.round(mix(character.charCodeAt(0) || 32, targetCharacter.charCodeAt(0), formation)));
          resolved = character;
        } else if (formation > 0.48) {
          character = " ";
        }
      }

      if (character === " " && resolved === " ") continue;

      let dx = 0;
      let dy = 0;
      if (!inLogo && pointer.active) {
        const offsetX = screenX - pointer.x;
        const offsetY = screenY - pointer.y;
        const radius = Math.hypot(offsetX, offsetY);
        const influence = Math.exp(-radius * radius * 10) * 0.075;
        dx += -offsetY * influence;
        dy += offsetX * influence;
      }
      if (!inLogo && pulse.age < 2.4) {
        const offsetX = screenX - pulse.x;
        const offsetY = screenY - pulse.y;
        const radius = Math.hypot(offsetX, offsetY);
        const ring = pulse.age * 1.35;
        const crest = Math.exp(-Math.pow((radius - ring) / 0.12, 2)) * Math.exp(-pulse.age * 1.8);
        const inverse = 1 / Math.max(radius, 0.001);
        dx += offsetX * inverse * crest * 0.1;
        dy += offsetY * inverse * crest * 0.1;
      }

      const pixelX = col * atlas.advance + dx * halfWidth;
      const pixelY = baseline + dy * halfHeight;
      const sourceBand = (((sourceRow % grid.rows) + grid.rows) % grid.rows) / grid.rows;
      const shimmer = Math.sin(spin * 0.62 + hash(col, row) * Math.PI * 2) * 0.08;
      const base = rampAt(colors, sourceBand + spin * 0.008 + shimmer);
      const brightness = mix(0.38, 0.83, clamp01(1 - distance));
      const ink = base.map((channel) => channel * brightness);

      if (character !== " ") pushCell(buffers, atlas, slotOf(character, WEIGHT_REGULAR), pixelX, pixelY, ink, 0.82, state);
      if (resolved !== " ") {
        pushCell(buffers, atlas, slotOf(resolved, WEIGHT_BOLD), pixelX, pixelY, logo, formation, state);
        pushCell(buffers, atlas, slotOf(resolved, WEIGHT_BOLD), pixelX, pixelY, [1, 0.96, 0.87], formation * 0.22, state);
      }
    }
  }
  return state.count;
}
