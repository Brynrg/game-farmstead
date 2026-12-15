// Pure game logic for Farmstead. All functions take SaveState and mutate it;
// no DOM access here so tests can import them directly.

import {
  CROPS,
  DAYS_PER_SEASON,
  EGG_LAY_INTERVAL,
  FEED_PER_BUY,
  FEED_PER_HEN_PER_DAY,
  GRID_COLS,
  GRID_ROWS,
  SAVE_SCHEMA_VERSION,
  SEASON_CONFIG,
} from "./types.ts";
import type { PlotState, SaveState } from "./types.ts";

export function freshState(): SaveState {
  const plots: PlotState[] = [];
  for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
    plots.push({ crop: -1, stage: 0, water: 0 });
  }
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    season: 0,
    day: 1,
    year: 1,
    coins: 60,
    hens: 1,
    feed: 2,
    eggStock: 0,
    plots,
  };
}

export function seasonOf(s: SaveState) {
  return SEASON_CONFIG[s.season % SEASON_CONFIG.length];
}

// Advance one in-game day: apply growth to watered/rained plots, then roll
// the calendar. Weather is season-default only — no random variance.
export function advanceDay(s: SaveState): void {
  const cfg = seasonOf(s);

  for (const plot of s.plots) {
    if (plot.crop < 0) continue;
    const crop = CROPS[plot.crop];
    const watered = plot.water > 0 || cfg.rainWater > 0;
    if (watered && plot.stage < crop.stages) {
      const growth = Math.max(1, Math.round(cfg.growBias));
      const needed = crop.stageDays; // days per stage
      plot.water = Math.max(0, plot.water - 1 + cfg.rainWater);
      // stageDays counted via simple counter reuse: each watered day adds
      // `growth` progress points; a stage needs `needed` points.
      plot.stage = Math.min(crop.stages, plot.stage + (growth >= needed ? needed : growth >= 1 ? 1 : 0));
    }
  }

  // Hens: eat feed, lay eggs on their interval.
  for (let h = 0; h < s.hens; h++) {
    if (s.feed > 0) {
      s.feed -= Math.min(FEED_PER_HEN_PER_DAY, s.feed);
      if (s.day % EGG_LAY_INTERVAL === 0) s.eggStock += 1;
    }
  }

  s.day += 1;
  if (s.day > DAYS_PER_SEASON) {
    s.day = 1;
    s.season = (s.season + 1) % SEASON_CONFIG.length;
    if (s.season === 0) s.year += 1;
  }
}

export function waterPlot(s: SaveState, idx: number): void {
  const plot = s.plots[idx];
  if (!plot || plot.crop < 0) return;
  plot.water = Math.min(3, plot.water + 2);
}

export function plantCrop(s: SaveState, idx: number, cropIndex: number): void {
  const crop = CROPS[cropIndex];
  if (!crop || s.coins < crop.seedCost) return;
  const plot = s.plots[idx];
  if (!plot || plot.crop !== -1) return;
  s.coins -= crop.seedCost;
  plot.crop = cropIndex;
  plot.stage = 0;
  plot.water = 0;
}

export function harvestPlot(s: SaveState, idx: number): number {
  const plot = s.plots[idx];
  if (!plot || plot.crop < 0) return 0;
  const crop = CROPS[plot.crop];
  if (plot.stage < crop.stages) return 0;
  s.coins += crop.sellPrice;
  plot.crop = -1;
  plot.stage = 0;
  plot.water = 0;
  return crop.sellPrice;
}

export function buyFeed(s: SaveState, cost: number): void {
  if (s.coins < cost) return;
  s.coins -= cost;
  s.feed += FEED_PER_BUY;
}

export function sellEggs(s: SaveState, price: number): number {
  const gain = s.eggStock * price;
  s.coins += gain;
  s.eggStock = 0;
  return gain;
}
