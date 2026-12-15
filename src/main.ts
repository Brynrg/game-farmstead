// Farmstead — entry point. Fixed-timestep loop with update/render separation.
// Pure game logic lives in ./game/logic.ts, rendering in ./game/render.ts,
// persistence in ./game/save.ts.

import { Game } from "speedrungames-sdk/game";
import "./styles.css";
import { CROPS, EGG_SELL_PRICE, HEN_FEED_COST, HEN_UPKEEP_PER_DAY } from "./game/types.ts";
import type { SaveState } from "./game/types.ts";
import {
  advanceDay,
  buyFeed,
  freshState,
  harvestPlot,
  plantCrop,
  sellEggs,
  waterPlot,
} from "./game/logic.ts";
import { clearState, loadState, saveState } from "./game/save.ts";
import { actionButtons, computeLayout, cropChips, draw, plotAt } from "./game/render.ts";

// Must match game.manifest.json#slug.
const SLUG: string = "farmstead";

const root = document.getElementById("app");
if (!root) throw new Error("#app element missing in index.html");

const canvas = document.createElement("canvas");
canvas.className = "game-canvas";
root.appendChild(canvas);

// ─── Fixed timestep: update advances the sim, draw only paints ────────────
const TICK_MS = 250; // fixed simulation step
const DAY_TICKS = 48; // ~12s of real time per in-game day

let state: SaveState = loadState(SLUG);
let acc = 0;
let tickCount = 0;
let flash = "";
let flashMs = 0;

function setFlash(msg: string): void {
  flash = msg;
  flashMs = 2500;
}

function update(dtMs: number): void {
  acc += dtMs;
  while (acc >= TICK_MS) {
    acc -= TICK_MS;
    tickCount += 1;
    if (tickCount >= DAY_TICKS) {
      tickCount = 0;
      endOfDay();
    }
  }
  if (flashMs > 0) flashMs -= dtMs;
}

function endOfDay(): void {
  advanceDay(state);
  state.coins = Math.max(0, state.coins - Math.max(0, state.hens) * HEN_UPKEEP_PER_DAY);
  persist();
}

function persist(): void {
  saveState(SLUG, state);
  refreshHud();
}

// ─── Input ──────────────────────────────────────────────────────────────────
// Crop chosen with the 1/2/3 keys or the chips drawn below the buttons.
let selectedCrop = 0;
// First-run hint: dismissed state lives in the same localStorage as the save.
const HINT_KEY = `${SLUG}:hint-dismissed`;
let showHint = true;
try {
  showHint = localStorage.getItem(HINT_KEY) !== "1";
} catch {
  /* storage disabled — hint just always shows */
}

function dismissHint(): void {
  showHint = false;
  try {
    localStorage.setItem(HINT_KEY, "1");
  } catch {
    /* noop */
  }
}

canvas.addEventListener("pointerdown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
  const py = ((e.clientY - rect.top) / rect.height) * canvas.height;

  if (showHint) {
    dismissHint();
    return;
  }
  cropChips(canvas.width, canvas.height).forEach((c, i) => {
    if (px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) {
      selectedCrop = i;
      return;
    }
  });
  for (const b of actionButtons(canvas.width, canvas.height)) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      onButton(b.label);
      return;
    }
  }
  const idx = plotAt(computeLayout(canvas.width, canvas.height), px, py);
  if (idx >= 0) onTapPlot(idx);
});

window.addEventListener("keydown", (e) => {
  if (showHint) {
    dismissHint();
    return;
  }
  if (e.key === "Enter" || e.key === " ") endOfDay();
  if (e.key === "1") selectedCrop = 0;
  if (e.key === "2") selectedCrop = 1;
  if (e.key === "3") selectedCrop = 2;
});

function onTapPlot(idx: number): void {
  const plot = state.plots[idx];
  if (!plot) return;
  if (plot.crop === -1) {
    plantCrop(state, idx, selectedCrop);
  } else if (plot.stage >= CROPS[plot.crop].stages) {
    const name = CROPS[plot.crop].name;
    const gain = harvestPlot(state, idx);
    setFlash(`Sold ${name} +${gain}`);
  } else {
    waterPlot(state, idx);
  }
  persist();
}

function onButton(label: string): void {
  if (label === "Water") {
    for (let i = 0; i < state.plots.length; i++) waterPlot(state, i);
  } else if (label === "Next Day") {
    tickCount = DAY_TICKS;
    endOfDay();
    tickCount = 0;
  } else if (label === "Buy Feed") {
    buyFeed(state, HEN_FEED_COST);
  } else if (label === "Sell Eggs") {
    const gain = sellEggs(state, EGG_SELL_PRICE);
    setFlash(gain > 0 ? `Eggs sold +${gain}` : "No eggs to sell");
  } else if (label === "Start fresh") {
    state = clearState(SLUG);
  }
  persist();
}

// ─── HUD: DOM status strip below the canvas ────────────────────────────────
const statusLine = document.createElement("div");
statusLine.className = "hud-strip";
statusLine.setAttribute("data-game-root", "farmstead");
root.appendChild(statusLine);

function refreshHud(): void {
  statusLine.textContent =
    `Farmstead · ${state.coins} coins · ${state.hens} hens · ${state.feed} feed · ${state.eggStock} eggs`;
}

// ─── Wiring ─────────────────────────────────────────────────────────────────
if (state.plots.length === 0) state = freshState();

const game = new Game(canvas);

game.onUpdate((g) => update(g.dt * 1000));
game.onDraw(({ ctx, width, height }) =>
  draw(ctx, width, height, state, flashMs > 0 ? flash : "", selectedCrop, showHint),
);

game.start();
