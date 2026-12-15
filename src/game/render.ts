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
  // Keep the sky/barn in farm-bg.png visible: the grid lives in the lower
  // ground band (roughly y=55%..92% of the artwork) instead of covering the
  // whole canvas.
  const groundTop = Math.max(top, h * 0.52);
  const groundBottom = h * 0.9;
  const availH = Math.max(80, groundBottom - groundTop);
  const gap = Math.max(4, Math.min(10, availW * 0.01));
  const cell = Math.min(
    (availW - gap * (GRID_COLS - 1)) / GRID_COLS,
    (availH - gap * (GRID_ROWS - 1)) / GRID_ROWS,
  );
  const gridX = pad + (availW - (cell * GRID_COLS + gap * (GRID_COLS - 1))) / 2;
  // Anchor the grid to the top of the ground band so hens/buttons below
  // stay inside the canvas.
  const gridY = groundTop;
  return { pad, top, cell, gap, gridX, gridY };
}

export interface ButtonRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

// Rough per-character width for the sans-serif stack we use; the longest
// label decides the widest single-row button so text never clips.
const CHAR_RATIO = 0.62;

export function actionButtons(w: number, h: number): ButtonRect[] {
  const labels = ["Water", "Next Day", "Buy Feed", "Sell Eggs", "Start fresh"];
  const l = computeLayout(w, h);
  const gap = 8;
  const bh = 34;
  const rowGap = 6;
  const avail = Math.max(0, w - l.pad * 2);
  const fontSize = 13;

  // Button width follows the label, not the plot cell: each button is sized
  // to its own text at the base font size, so labels never clip or squeeze.
  const widths = labels.map((s) => s.length * fontSize * CHAR_RATIO + 12);

  // Greedy-pack buttons into rows of `avail` px; phones wrap to two rows.
  const rows: { start: number; count: number; width: number }[] = [];
  let i = 0;
  while (i < labels.length) {
    let count = 1;
    let rowWidth = widths[i];
    while (i + count < labels.length && rowWidth + gap + widths[i + count] <= avail) {
      rowWidth += gap + widths[i + count];
      count++;
    }
    rows.push({ start: i, count, width: Math.min(avail, rowWidth) });
    i += count;
  }

  // Anchor just below the grid, but keep every row inside the canvas.
  const totalH = bh * rows.length + rowGap * (rows.length - 1);
  const gridBottom = l.gridY + l.cell * GRID_ROWS + l.gap * (GRID_ROWS - 1);
  const y0 = Math.min(Math.max(gridBottom + 10, l.top), Math.max(l.top, h - totalH - l.pad * 0.5));

  const out: ButtonRect[] = [];
  rows.forEach((r, rowIdx) => {
    // If a single row still overflows, shrink its buttons proportionally.
    const scale = Math.min(1, (r.width - gap * (r.count - 1)) / widths.slice(r.start, r.start + r.count).reduce((a, b) => a + b, 0));
    let x = (w - r.width) / 2;
    for (let k = 0; k < r.count; k++) {
      const bwx = widths[r.start + k] * scale;
      out.push({ x, y: y0 + rowIdx * (bh + rowGap), w: bwx, h: bh, label: labels[r.start + k] });
      x += bwx + gap;
    }
  });
  return out;
}

// Chip rects for the crop selector: one row of `count` chips, sitting below
// the action buttons and inside the canvas. Mirrors the button row packing so
// the two rows stay aligned at every width.
export function cropChips(w: number, h: number, count = CROPS.length): ButtonRect[] {
  const l = computeLayout(w, h);
  const buttons = actionButtons(w, h);
  const lastRow = buttons.reduce((max, b) => Math.max(max, b.y + b.h), 0);
  const bh = 30;
  const gap = 8;
  const avail = Math.max(0, w - l.pad * 2);
  const cw = (avail - gap * (count - 1)) / count;
  const y = Math.min(lastRow + 8, h - bh - l.pad * 0.5);
  const x0 = l.pad;
  const out: ButtonRect[] = [];
  for (let i = 0; i < count; i++) {
    out.push({ x: x0 + i * (cw + gap), y, w: cw, h: bh, label: `${CROPS[i].name} ${CROPS[i].seedCost}c` });
  }
  return out;
}

// Font size for button labels: follows the button width (not the plot cell),
// so labels scale with the space actually available for them.
export function buttonFontSize(b: ButtonRect): number {
  return Math.max(12, Math.min(16, Math.floor(b.w * 0.22)));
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
  selectedCrop: number,
  showHint: boolean,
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

  // Hen area: a strip across the full canvas width below the plot grid, one
  // hen per hen owned (capped to what fits), drawn large enough to read.
  const henSize = Math.max(36, Math.min(52, h * 0.09));
  const henY = Math.max(h * 0.55, Math.min(h - henSize - 40, l.gridY + l.cell * GRID_ROWS + l.gap * (GRID_ROWS - 1) + 8));
  const henCount = Math.min(Math.max(0, s.hens), Math.max(1, Math.floor((w - l.pad * 2) / (henSize + 8))));
  for (let i = 0; i < henCount; i++) {
    const hx = l.pad + i * (henSize + 8);
    if (henImg.complete && henImg.naturalWidth > 0) {
      ctx.drawImage(henImg, hx, henY, henSize, henSize);
    } else {
      ctx.fillStyle = "#c9a56b";
      ctx.beginPath();
      ctx.arc(hx + henSize / 2, henY + henSize / 2, henSize * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Buttons
  ctx.textAlign = "center";
  for (const b of actionButtons(w, h)) {
    ctx.fillStyle = "#f2efe4";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.font = `${buttonFontSize(b)}px system-ui, sans-serif`;
    ctx.fillStyle = "#1d2b16";
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }

  // Crop chips: tappable selector showing each crop's seed cost. Keys 1/2/3
  // pick the same chips; the active one gets a lighter background.
  const chips = cropChips(w, h);
  chips.forEach((c, i) => {
    ctx.fillStyle = i === selectedCrop ? "#fff7dc" : "#e2ddca";
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.font = `${Math.max(12, Math.min(15, Math.floor(c.w * 0.16)))}px system-ui, sans-serif`;
    ctx.fillStyle = "#1d2b16";
    ctx.fillText(`${i + 1} ${c.label}`, c.x + c.w / 2, c.y + c.h / 2 + 1);
  });

  // First-run how-to overlay (tap anywhere or press Enter to dismiss).
  if (showHint) {
    ctx.fillStyle = "rgba(15, 25, 10, 0.82)";
    ctx.fillRect(0, 0, w, h);
    const boxW = Math.min(w - 24, 520);
    const boxX = (w - boxW) / 2;
    const boxY = h * 0.28;
    ctx.fillStyle = "#f2efe4";
    ctx.fillRect(boxX, boxY, boxW, 150);
    ctx.fillStyle = "#1d2b16";
    ctx.font = "bold 18px system-ui, sans-serif";
    ctx.fillText("Farmstead", boxX + boxW / 2, boxY + 28);
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Tap a plot to plant, tap again to water. Harvest when ripe.", boxX + boxW / 2, boxY + 58);
    ctx.fillText("Pick crops with the chips or keys 1/2/3. Buy feed, sell eggs.", boxX + boxW / 2, boxY + 82);
    ctx.fillText("Press Enter or Space for the next day.", boxX + boxW / 2, boxY + 106);
    ctx.fillStyle = "#7a6b3f";
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText("Tap anywhere to start", boxX + boxW / 2, boxY + 132);
  }

  // Flash message
  if (flash) {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(w / 2 - 90, h - 96, 180, 26);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(flash, w / 2, h - 83);
  }
}
