// Canvas renderer for Farmstead. Draw-only: reads SaveState, never mutates.
// Layout is computed from the canvas CSS size so mobile/portrait stays sane.

import { CROPS, GRID_COLS, GRID_ROWS } from "./types.ts";
import type { SaveState } from "./types.ts";
import { seasonOf } from "./logic.ts";

export interface Layout {
  pad: number;
  top: number;
  cell: number;
  gap: number;
  gridX: number;
  gridY: number;
}

export function computeLayout(w: number, h: number): Layout {
  const pad = Math.max(12, Math.min(w, h) * 0.04);
  const top = pad + 56; // HUD strip inside canvas
  const availW = w - pad * 2;
  const availH = Math.max(80, h - top - pad - 64); // room for buttons row
  const gap = Math.max(4, Math.min(10, availW * 0.01));
  const cell = Math.min(
    (availW - gap * (GRID_COLS - 1)) / GRID_COLS,
    (availH - gap * (GRID_ROWS - 1)) / GRID_ROWS,
  );
  const gridX = pad + (availW - (cell * GRID_COLS + gap * (GRID_COLS - 1))) / 2;
  const gridY = top + Math.max(0, (availH - (cell * GRID_ROWS + gap * (GRID_ROWS - 1))) / 2);
  return { pad, top, cell, gap, gridX, gridY };
}

export interface ButtonRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export function actionButtons(w: number, h: number): ButtonRect[] {
  const labels = ["Water", "Next Day", "Buy Feed", "Sell Eggs", "Start fresh"];
  const l = computeLayout(w, h);
  const bw = Math.min(120, (w - l.pad * 2 - 8 * (labels.length - 1)) / labels.length);
  const bh = 34;
  const y = Math.min(h - bh - l.pad, l.gridY + l.cell * GRID_ROWS + l.gap * (GRID_ROWS - 1) + 12);
  const total = bw * labels.length + 8 * (labels.length - 1);
  const x0 = (w - total) / 2;
  return labels.map((label, i) => ({ x: x0 + i * (bw + 8), y, w: bw, h: bh, label }));
}

export function plotAt(l: Layout, px: number, py: number): number {
  const gx = px - l.gridX;
  const gy = py - l.gridY;
  if (gx < 0 || gy < 0) return -1;
  const step = l.cell + l.gap;
  const col = Math.floor(gx / step);
  const row = Math.floor(gy / step);
  if (gx - col * step > l.cell || gy - row * step > l.cell) return -1;
  if (col >= GRID_COLS || row >= GRID_ROWS) return -1;
  return row * GRID_COLS + col;
}

// Pre-generated art (created once via the local image model, committed to
// assets/ with relative URLs so CI never needs the model).
const bgImg = new Image();
bgImg.src = "./assets/farm-bg.png";
const henImg = new Image();
henImg.src = "./assets/hen.png";

export function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: SaveState,
  flash: string,
): void {
  const cfg = seasonOf(s);

  // Sky: pre-generated background, tiled to cover; flat color underneath
  // keeps the scene sane until the PNG loads.
  ctx.fillStyle = cfg.sky;
  ctx.fillRect(0, 0, w, h);
  if (bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, 0, 0, w, h);
  }

  // Ground band
  const l = computeLayout(w, h);
  ctx.fillStyle = "#6b4a2f";
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  // HUD inside canvas
  ctx.fillStyle = "#1d2b16";
  ctx.fillRect(0, 0, w, l.top);
  ctx.fillStyle = "#f2efe4";
  ctx.font = `bold ${Math.max(18, Math.floor(l.top * 0.35))}px system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("Farmstead", l.pad, l.top * 0.36);
  ctx.font = `${Math.max(13, Math.floor(l.top * 0.24))}px system-ui, sans-serif`;
  ctx.fillText(
    `${cfg.name} · Day ${s.day} · Year ${s.year} · ${s.coins}c · ${s.hens} hens · ${s.feed} feed · ${s.eggStock} eggs`,
    l.pad,
    l.top * 0.72,
  );

  // Plots
  const step = l.cell + l.gap;
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const idx = row * GRID_COLS + col;
      const x = l.gridX + col * step;
      const y = l.gridY + row * step;
      const plot = s.plots[idx];
      ctx.fillStyle = "#8a6a44";
      ctx.fillRect(x, y, l.cell, l.cell);
      ctx.strokeStyle = "#5c4327";
      ctx.strokeRect?.(x + 0.5, y + 0.5, l.cell - 1, l.cell - 1);

      if (plot && plot.crop >= 0) {
        const crop = CROPS[plot.crop];
        const frac = plot.stage / crop.stages;
        // stem
        ctx.strokeStyle = "#3f7d2c";
        ctx.lineWidth = Math.max(2, l.cell * 0.05);
        ctx.beginPath();
        ctx.moveTo(x + l.cell / 2, y + l.cell * 0.85);
        ctx.lineTo(x + l.cell / 2, y + l.cell * (0.85 - 0.6 * frac));
        ctx.stroke();
        ctx.lineWidth = 1;
        // fruit dot
        ctx.fillStyle = crop.color;
        const r = l.cell * (0.1 + 0.12 * frac);
        ctx.beginPath();
        ctx.arc(x + l.cell / 2, y + l.cell * (0.85 - 0.6 * frac), r, 0, Math.PI * 2);
        ctx.fill();
        // water pips
        ctx.fillStyle = "#4ea8d8";
        for (let p = 0; p < plot.water; p++) {
          ctx.fillRect(x + 4 + p * 6, y + l.cell - 8, 4, 4);
        }
      }
    }
  }

  // Hen strip
  for (let i = 0; i < Math.min(s.hens, 6); i++) {
    const hx = l.pad + i * 26;
    const hy = h - 52;
    if (henImg.complete && henImg.naturalWidth > 0) {
      ctx.drawImage(henImg, hx, hy, 20, 20);
    } else {
      ctx.fillStyle = "#c9a56b";
      ctx.beginPath();
      ctx.arc(hx + 8, hy + 8, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Buttons
  ctx.font = `${Math.max(13, Math.floor(l.cell * 0.28))}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  for (const b of actionButtons(w, h)) {
    ctx.fillStyle = "#f2efe4";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = "#1d2b16";
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }

  // Flash message
  if (flash) {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(w / 2 - 90, h - 96, 180, 26);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(flash, w / 2, h - 83);
  }
}
