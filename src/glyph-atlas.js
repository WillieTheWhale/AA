// Adapted from Arlan Marat's MIT-licensed glyph-atlas.ts.
export const WEIGHT_REGULAR = 0;
export const WEIGHT_BOLD = 1;
const WEIGHT_COUNT = 2;

export function buildAtlas(gl, tex, scratch, glyphs, inkSize) {
  const ctx = scratch.getContext("2d");
  const baseFont = `${inkSize}px "Geist Mono", monospace`;
  ctx.font = baseFont;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const advance = ctx.measureText("M").width;
  let asc = 0;
  let desc = 0;

  for (let weight = 0; weight < WEIGHT_COUNT; weight += 1) {
    ctx.font = weight === WEIGHT_BOLD ? `600 ${baseFont}` : `400 ${baseFont}`;
    for (const glyph of glyphs) {
      const metric = ctx.measureText(glyph);
      asc = Math.max(asc, metric.actualBoundingBoxAscent || inkSize * 0.8);
      desc = Math.max(desc, metric.actualBoundingBoxDescent || inkSize * 0.25);
    }
  }

  const pad = Math.max(2, Math.ceil(inkSize * 0.18));
  const cellW = Math.max(1, Math.ceil(advance + pad * 2));
  const cellH = Math.max(1, Math.ceil(asc + desc + pad * 2));
  const baseline = pad + Math.ceil(asc);
  const count = glyphs.length * WEIGHT_COUNT;
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);

  scratch.width = cols * cellW;
  scratch.height = rows * cellH;
  ctx.clearRect(0, 0, scratch.width, scratch.height);
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const uvs = new Array(count);
  for (let weight = 0; weight < WEIGHT_COUNT; weight += 1) {
    ctx.font = weight === WEIGHT_BOLD ? `600 ${baseFont}` : `400 ${baseFont}`;
    glyphs.forEach((glyph, index) => {
      const slot = weight * glyphs.length + index;
      const cx = (slot % cols) * cellW;
      const cy = Math.floor(slot / cols) * cellH;
      ctx.fillText(glyph, cx + pad, cy + baseline);
      uvs[slot] = [
        cx / scratch.width,
        cy / scratch.height,
        (cx + cellW) / scratch.width,
        (cy + cellH) / scratch.height,
      ];
    });
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
  return { inkSize, advance, cellW, cellH, baseline, pad, uvs };
}
