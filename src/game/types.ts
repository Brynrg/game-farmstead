// Farmstead shared types and tuning constants. MVP scope: 3 crops, hens,
// 4 seasons with season-default weather only (no random variance).

export const SAVE_SCHEMA_VERSION = 1;

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type SeasonName = (typeof SEASONS)[number];

// Season defaults (MVP: weather = season-default only, no random variance).
// growBias multiplies daily growth ticks; rainWater counts as free watering.
export interface SeasonConfig {
  readonly name: SeasonName;
  readonly growBias: number;
  readonly rainWater: number; // water points granted per day by season weather
  readonly sky: string;
}

export const SEASON_CONFIG: readonly SeasonConfig[] = [
  { name: "Spring", growBias: 1.2, rainWater: 2, sky: "#7ec8e8" },
  { name: "Summer", growBias: 1.5, rainWater: 0, sky: "#8fd0f0" },
  { name: "Autumn", growBias: 0.8, rainWater: 1, sky: "#c9a06a" },
  { name: "Winter", growBias: 0.2, rainWater: 1, sky: "#aebfd0" },
];

export const DAYS_PER_SEASON = 7;

export interface CropDef {
  readonly name: string;
  readonly seedCost: number;
  readonly sellPrice: number;
  readonly stages: number; // growth stages to maturity
  readonly stageDays: number; // watered days per stage
  readonly color: string;
}

// Exactly 3 crops for MVP.
export const CROPS: readonly CropDef[] = [
  { name: "Wheat", seedCost: 8, sellPrice: 18, stages: 3, stageDays: 2, color: "#d9b23a" },
  { name: "Carrot", seedCost: 12, sellPrice: 30, stages: 3, stageDays: 3, color: "#e07f2e" },
  { name: "Pumpkin", seedCost: 20, sellPrice: 55, stages: 4, stageDays: 4, color: "#d2691e" },
];

// Hen economy: buy feed, hens eat it and lay eggs; eggs sell for coins.
export const HEN_UPKEEP_PER_DAY = 2; // coins per hen per day
export const HEN_FEED_COST = 6; // coins per feed purchase (3 feed)
export const FEED_PER_BUY = 3;
export const FEED_PER_HEN_PER_DAY = 1;
export const EGG_LAY_INTERVAL = 2; // lay every N days per hen when fed
export const EGG_SELL_PRICE = 10;

export interface PlotState {
  crop: number; // index into CROPS, -1 = empty
  stage: number;
  water: number;
}

export interface SaveState {
  schemaVersion: number;
  season: number; // 0..3
  day: number; // 1..DAYS_PER_SEASON
  year: number;
  coins: number;
  hens: number;
  feed: number;
  eggStock: number;
  plots: PlotState[];
}

export const GRID_COLS = 6;
export const GRID_ROWS = 4;
