# ttfx docs site

Vite multi-page site deployed to GitHub Pages (`docs/**` pushes build `docs/dist`).

```sh
cd docs
npm install
npm run dev      # http://localhost:5178
npm run build    # dist/ (wired for the /ttfx-js/ subpath via relative URLs)
```

Notes:

- The headers are riso prints: `src/dither.ts` is one WebGL shader per scene
  (planet, rings, rain, waves, tunnel, horizon, plus a quiet site backdrop),
  ordered-dithered in two misregistered inks. The text is masked so the
  animation runs behind it without hurting legibility. They run at 30 fps,
  slower under `prefers-reduced-motion`; `?motion` forces full speed.
- The engine itself (`ttfx-node/web`, WebAssembly) runs on the effects
  playground and the Web demo only; the wasm is imported from
  `node_modules` via `?url`, so there is no copy step.
- `src/cli-help.json` is the real `--help` for the CLI and all 37 effects.
- `public/og.png` is the social card + favicon. `og:image`/`twitter:image`
  use the absolute Pages URL; update them if the domain ever changes.
