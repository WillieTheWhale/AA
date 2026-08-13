# Applied Analysis

A single-screen landing page for an independent AI research lab. The hero is a live WebGL ASCII field that resolves into the Applied Analysis wordmark; the only interface element is the email capture control.

Live at <https://williethewhale.github.io/AA/>.

## Run locally

```bash
npm install
npm run dev -- --port 4173
```

Open <http://127.0.0.1:4173/>.

## Production check

```bash
npm run build
npm run preview -- --port 4174
```

Pushes to `main` are built and deployed to GitHub Pages automatically.

## Design and implementation

- The WebGL architecture is adapted from the MIT-licensed source embedded in Arlan Marat’s [Midjourney Medical ASCII Vault entry](https://www.arlan.me/vault/midjourney): one rasterized glyph atlas, instanced text quads, radial vortex sampling, target-stencil condensation, and a CRT post-process.
- `APPLIED ANALYSIS` replaces the original resolver target.
- The field language concerns world models, embodied intelligence, state estimation, simulation, and robotics.
- The palette is carbon `#050606`, bone `#E8E1D2`, amber `#D1A85B`, violet `#776BFF`, and signal gray `#8E9692`.
- Geist Sans and Geist Mono are bundled from Vercel’s official npm package. No Google Fonts or runtime asset requests are used.
- The page includes WebGL/no-script fallbacks, reduced-motion handling, viewport-safe mobile sizing, and an accessible email form.

External-source and licensing notes are recorded in [SOURCES.md](./SOURCES.md).

## Figma handoff

The intended handoff is to capture the running page with the authenticated Figma plugin into the existing Applied Analysis Figma file. Do not redraw the effect manually—the browser implementation is the source of truth.
