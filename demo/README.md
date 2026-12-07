# Demo sources

Every visual in the README is made from a source in this folder, and all of them
use one look: the `studio` theme of
[diagram-skills](https://github.com/Paldom/diagram-skills) (canvas `#EEEFF4`, ink
`#232F3E`, one amber highlight).

| Asset | Source | Made with |
| --- | --- | --- |
| `lineage-mode.gif`, terminal half | `session.json` | `cast-storyboard` and `cast-render` from [terminaltor](https://github.com/Paldom/terminaltor) |
| `lineage-mode.gif`, app half | `scenario.yaml`, `theme.yaml`, `app/` | `walkthrough-record` from [screenshooter](https://github.com/Paldom/screenshooter) |
| `shot-number.png`, `shot-column.png` | `shots.sh`, `app/` | a headless Chrome and `ffmpeg` |
| `how-it-works.png` | `how-it-works.spec.json` | `illustration-draw` from diagram-skills |

- **The terminal half is mocked.** Nothing runs when it is compiled. What it
  shows is real: `problems: 0`, `OK` and the two line counts are the checker's
  output on `app/` (13 lines before `problems: 0`, 4 after it).
- **The app half and the stills are the app itself.** `app/` is a throwaway
  Next.js dashboard. Its lineage components are not checked in here:
  `sync-assets.mjs` copies them from `skills/*/assets` every time the app starts,
  so they always show the code the skills ship.

## Regenerate the clip and the stills

1. **[Required]** Build and serve the app on port 3947:

   ```bash
   cd demo/app
   npm install
   npm run build
   npm run start
   ```

2. **[Required]** In a second terminal, record the tour in an agent session that
   has the recorder. It writes `demo/out/lineage-mode.mp4`:

   ```text
   /walkthrough-record demo/scenario.yaml with demo/out as the output directory
   ```

3. **[Required]** Compile and render the terminal half at the same size and
   frame rate:

   ```text
   /cast-storyboard compile demo/session.json to demo/out/session.cast
   /cast-render render demo/out/session.cast as demo/out/session.mp4: a 960x540 clip at 30 fps, speed 1.6, hold 0.5, theme EEEFF4,232F3E,232F3E,E8563F,2E7A3F,B7791F,2F5FA8,5B4AAE,2F5FA8,5B6472,5B6472,E8563F,2E7A3F,B7791F,2F5FA8,5B4AAE,2F5FA8,232F3E
   ```

4. **[Required]** Join the two halves. This writes `demo/lineage-mode.gif` and
   needs `ffmpeg` and `gifsicle`:

   ```bash
   demo/join.sh
   ```

5. **[Required]** Take the two stills while the app is still running. Both
   states are reached by URL (`?focus=` and `?fcol=`), so this needs only Chrome
   and `ffmpeg`; set `CHROME` if yours is not in `/Applications`:

   ```bash
   demo/shots.sh
   ```

6. **[Optional]** Check the app's registry: ask the agent to "check the lineage
   registry in demo/app" (`/lineage-registry`). It should report no problems. If
   its output changed, update `session.json` to match.

`npm run build` doubles as the compile check for the bundled components: it fails
if an asset no longer type-checks against the registry loader.

## Regenerate the illustration

1. **[Required]** Compile the spec:

   ```text
   /illustration-draw compile demo/how-it-works.spec.json to demo/out/how-it-works.svg
   ```

2. **[Required]** Export it at double size and keep the two bands that hold the
   drawing. The spec keeps the 1200x627 canvas because a shorter one makes the
   compiler shrink the type:

   ```bash
   rsvg-convert -w 2400 demo/out/how-it-works.svg -o demo/out/how-it-works@2x.png
   ffmpeg -y -i demo/out/how-it-works@2x.png -filter_complex "[0]crop=2400:660:0:220[a];[0]crop=2400:230:0:1000[b];[a][b]vstack" demo/how-it-works.png
   ```
