# Farmstead

A tiny farm simulator that ships on [speedrungames.net](https://speedrungames.net/games/farmstead/).

Plant crops on a 6×4 plot grid, water them, harvest when ripe, and keep hens
for eggs. Four seasons change the growth rate and bring rain; there is no
weather menu to fiddle with. Buy feed, sell eggs, survive the winter.

## Controls

- Tap a plot to plant the selected crop; tap again to water it; tap a ripe crop to harvest.
- Crop chips (or keys `1` / `2` / `3`) pick Wheat, Carrot or Pumpkin and show each seed cost.
- Buttons: Water, Next Day, Buy Feed, Sell Eggs, Start fresh. Keys `Enter` / `Space` also advance the day.
- A one-time how-to overlay appears on first load; tap anywhere to dismiss it (remembered via localStorage).

Progress (coins, hens, feed, eggs, plots) persists in `localStorage` under the `farmstead` slug.

## Dev commands

```bash
npm ci            # or npm ci
npm run dev           # http://localhost:5173
npm run build         # → dist/
npm run typecheck
npm run lint:paths    # relative-path check over dist/
npm test              # Playwright suite against `vite preview` (needs `npm run build` first)
```

## Deploy

Push to `main`. `.github/workflows/deploy.yml` reads `game.manifest.json` and calls the portal's reusable deploy workflow — CI + the preview must pass, then a portal PR auto-merges. Don't copy files into the portal by hand.

## Layout

```
src/main.ts            # Entry: game wiring, input, HUD
src/game/logic.ts      # Pure state transitions
src/game/render.ts     # Canvas drawing, layout, button/chip geometry
src/game/save.ts       # localStorage load/save/clear
src/game/types.ts      # Seasons, crops, hen economy constants
public/assets/         # farm-bg.png, hen.png (see ASSETS.md)
tests/                 # Playwright specs: logic, layout, asset headers, smoke
scripts/               # check-relative-paths.mjs, deploy-portal.mjs
```

See [AGENTS.md](AGENTS.md) for the full template playbook.
