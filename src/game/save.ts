// Versioned localStorage persistence for Farmstead. Schema changes bump
// SAVE_SCHEMA_VERSION; migrate() upgrades old stamps, and a corrupt or
// mismatched save falls back to an explicit fresh state (never half-applied).

import { SAVE_SCHEMA_VERSION } from "./types.ts";
import type { SaveState } from "./types.ts";
import { freshState } from "./logic.ts";

export function saveState(key: string, s: SaveState): void {
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    /* storage full / disabled — game keeps running in-memory */
  }
}

export function loadState(key: string): SaveState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return freshState();
  }
  if (!raw) return freshState();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return freshState();
  }

  const s = migrate(parsed);
  return s ?? freshState();
}

export function clearState(key: string): SaveState {
  try {
    localStorage.removeItem(key);
  } catch {
    /* noop */
  }
  return freshState();
}

// Upgrade a parsed save to the current schema. Returns null if the shape is
// unusable, which makes loadState start fresh instead of half-restoring.
function migrate(parsed: unknown): SaveState | null {
  if (typeof parsed !== "object" || parsed === null) return null;
  const s = parsed as Partial<SaveState>;
  if (typeof s.season !== "number" || typeof s.day !== "number" || !Array.isArray(s.plots)) {
    return null;
  }
  const version = typeof s.schemaVersion === "number" ? s.schemaVersion : 0;
  if (version > SAVE_SCHEMA_VERSION) return null;

  const base = freshState();
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    season: clamp(s.season, 0, 3, base.season),
    day: clamp(s.day, 1, 7, base.day),
    year: typeof s.year === "number" ? Math.max(1, Math.floor(s.year)) : base.year,
    coins: typeof s.coins === "number" ? Math.max(0, Math.floor(s.coins)) : base.coins,
    hens: typeof s.hens === "number" ? Math.max(0, Math.floor(s.hens)) : base.hens,
    feed: typeof s.feed === "number" ? Math.max(0, Math.floor(s.feed)) : base.feed,
    eggStock: typeof s.eggStock === "number" ? Math.max(0, Math.floor(s.eggStock)) : base.eggStock,
    plots: s.plots.slice(0, base.plots.length).map((p) => ({
      crop: typeof p?.crop === "number" ? Math.floor(p.crop) : -1,
      stage: typeof p?.stage === "number" ? Math.max(0, Math.floor(p.stage)) : 0,
      water: typeof p?.water === "number" ? Math.max(0, Math.floor(p.water)) : 0,
    })),
  };
}

function clamp(v: number, lo: number, hi: number, fallback: number): number {
  if (typeof v !== "number" || Number.isNaN(v)) return fallback;
  return Math.min(hi, Math.max(lo, Math.floor(v)));
}
