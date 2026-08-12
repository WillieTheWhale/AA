import { buildAtlas } from "./glyph-atlas.js";
import { createRenderer } from "./renderer.js";
import { composeField, makeBuffers, makeTarget } from "./vortex-field.js";

const TARGET_ROWS = [
  "    ___    ____  ____  __    ______________     ___    _   _____    ____  _______ _________",
  "   /   |  / __ \\/ __ \\/ /   /  _/ ____/ __ \\   /   |  / | / /   |  / /\\ \\/ / ___//  _/ ___/",
  "  / /| | / /_/ / /_/ / /    / // __/ / / / /  / /| | /  |/ / /| | / /  \\  /\\__ \\ / / \\__ \\ ",
  " / ___ |/ ____/ ____/ /____/ // /___/ /_/ /  / ___ |/ /|  / ___ |/ /___/ /___/ // / ___/ / ",
  "/_/  |_/_/   /_/   /_____/___/_____/_____/  /_/  |_/_/ |_/_/  |_/_____/_//____/___//____/  ",
];

const FIELD_TEXT = `world models learn compact dynamics from streams of partial observation
action conditioned prediction under uncertainty
embodied intelligence begins with state estimation before policy
latent geometry is a hypothesis about what persists
sensor fusion is analysis applied at the boundary between signal and action
learn the transition not the theater
systems should reveal what they know and what they do not
small research teams move by making uncertainty legible
simulation is useful when reality remains the judge
compress observations preserve consequences
robots turn inference into contact
measure twice intervene once
the map should update when the world disagrees
generalization is behavior under changed conditions
prediction becomes useful when it survives intervention
applied analysis
state action consequence
the shortest path to a new capability is a better experiment
models are instruments before they are products`;

const toRgb = (hex) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};

const canvas = document.querySelector("#signal");
const fallback = document.querySelector("#fallback-mark");
const renderer = createRenderer(canvas);

canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  canvas.classList.remove("is-ready");
  fallback.classList.add("is-visible");
});

if (!renderer) {
  fallback.classList.add("is-visible");
} else {
  const { gl } = renderer;
  const glyphs = [];
  const lookup = Object.create(null);
  const addGlyph = (character) => {
    if (lookup[character] !== undefined) return;
    lookup[character] = glyphs.length;
    glyphs.push(character);
  };
  for (let code = 32; code <= 126; code += 1) addGlyph(String.fromCharCode(code));
  addGlyph(" ");
  const spaceSlot = lookup[" "];
  const slotOf = (character, weight) => weight * glyphs.length + (lookup[character] ?? spaceSlot);
  const target = makeTarget(TARGET_ROWS);
  const source = FIELD_TEXT.split("\n");
  const pointer = { x: 0, y: 0, active: false };
  const pulse = { x: 0, y: 0, age: 99 };
  let atlas;
  let grid;
  let buffers;
  let width = 0;
  let height = 0;
  let startTime = 0;
  let lastTime = 0;
  let firstFrame = true;
  let animationFrame = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const rebuild = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width * dpr));
    height = Math.max(1, Math.round(rect.height * dpr));

    const desiredRows = width < 620 ? 54 : 34;
    const sizeFromHeight = height / desiredRows;
    const sizeFromWidth = width / Math.max(1, target.width * 0.61);
    const inkSize = Math.max(7, Math.floor(Math.min(sizeFromHeight, sizeFromWidth)));
    atlas = buildAtlas(gl, renderer.glyphTex, renderer.scratch, glyphs, inkSize);
    const rows = Math.max(target.rows.length + 10, Math.ceil(height / inkSize) + 1);
    const cols = Math.max(target.width, Math.floor(width / atlas.advance));
    const contentHeight = rows * inkSize;
    grid = {
      cols,
      rows,
      inkSize,
      vOffset: Math.round((height - contentHeight) / 2),
      targetX: Math.max(0, Math.round((cols - target.width) / 2)),
      targetY: Math.max(0, Math.round((rows - target.rows.length) / 2) - 2),
    };
    buffers = makeBuffers(rows * cols * 3);
    renderer.allocateCells(buffers);
    renderer.resizeTargets(width, height);
  };

  const resizeObserver = new ResizeObserver(() => {
    rebuild();
    if (reducedMotion && !animationFrame) animationFrame = requestAnimationFrame(frame);
  });
  resizeObserver.observe(canvas);
  rebuild();

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    pointer.active = true;
  });
  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });
  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    pulse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pulse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    pulse.age = 0;
  });

  const frame = (time) => {
    animationFrame = 0;
    if (!startTime) startTime = time - (reducedMotion ? 2900 : 0);
    const delta = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 0;
    lastTime = time;
    pulse.age += delta;
    const elapsed = time - startTime;
    const background = toRgb("#050606");
    const count = composeField({
      grid,
      atlas,
      buffers,
      source,
      target,
      elapsed,
      colors: [toRgb("#d1a85b"), toRgb("#776bff"), toRgb("#8e9692")],
      logo: toRgb("#e8e1d2"),
      slotOf,
      pointer,
      pulse,
    });
    renderer.drawField(count, buffers, background);
    renderer.drawCrt(elapsed / 1000, width, height, {
      scanline: 0.18,
      aberration: 0.58,
      curvature: 0.6,
      background,
    });
    if (firstFrame) {
      firstFrame = false;
      canvas.classList.add("is-ready");
    }
    if (!reducedMotion && !document.hidden) animationFrame = requestAnimationFrame(frame);
  };
  animationFrame = requestAnimationFrame(frame);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !reducedMotion && !animationFrame) {
      lastTime = 0;
      animationFrame = requestAnimationFrame(frame);
    }
  });
}

const form = document.querySelector("#signal-form");
const email = document.querySelector("#email");
const status = document.querySelector("#form-status");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!email.checkValidity()) {
    email.reportValidity();
    return;
  }
  form.classList.add("is-sent");
  status.textContent = "Signal received";
  email.disabled = true;
  form.querySelector("button").disabled = true;
});
