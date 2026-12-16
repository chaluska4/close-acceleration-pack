# Close Acceleration Pack V2: product video (production source)

This builds the 60-second product video from the **real, running application**. It is isolated from the app: it has its own `package.json` and `node_modules`, and never imports app code. It only clicks the app in a browser, the way a visitor would.

## Re-render

```bash
# 0. Start the app (two terminals, from the repo root)
make api        # http://127.0.0.1:8000
make web-live   # http://localhost:5173

# 1. Install once (Node 20+)
cd video-production && npm install

# 2. Capture real app states and download the revised workbook
node scripts/capture.mjs
../.venv/bin/python scripts/workbook_to_html.py   # faithful render of the downloaded .xlsx + checks
node scripts/capture-workbook.mjs

# 3. Compose the original soundtrack (deterministic)
../.venv/bin/python scripts/compose_music.py

# 4. Render and verify: final MP4, silent MP4, thumbnail, review frames, contact sheet
node scripts/render.mjs              # add --draft for a quick CRF 23 pass
node scripts/render.mjs --deliver    # also copy the deliverables to ~/Desktop/Close-Acceleration-Pack-V2-Video

# Optional: preview and edit the timeline interactively
npx remotion studio src/index.ts
```

`render.mjs` refuses to run if any of 16 fact checks fail (`scripts/verify-facts.mjs`). It also refuses if less than 2 GB of disk is free. It uses an already-installed Playwright Chromium headless shell, renders at concurrency 2 (sized for 8 GB RAM), and streams frames straight to the encoder, so no folder of intermediate frames is written.

## Layout

| Path | What it is |
|---|---|
| `scripts/capture.mjs` | Playwright run of the real app at 1440×810 @2×: stills, element rectangles and facts go to `public/capture/` |
| `scripts/workbook_to_html.py`, `capture-workbook.mjs` | Render the actual downloaded workbook (Variance Detail, December) and screenshot it |
| `scripts/compose_music.py` | The original numpy-synthesized score (see `docs/Music-License.md`) |
| `src/Video.tsx` | The whole timeline: camera keys, stills, highlights, cursor paths and captions |
| `src/components.tsx`, `src/motion.ts`, `src/theme.ts` | Window, spotlight, callout, cursor, captions; easing and camera maths; brand palette |
| `docs/` | Storyboard, quality review and music license |
| `public/brand/CH.svg` | A copy of the official monogram from the portfolio repo (that repo was not modified) |
