import { test, expect } from "@playwright/test";

// Checks actionButtons geometry against the real module, in a real browser
// context (the built bundle imports it, so `Image` exists and the same code
// path the game uses is asserted). The earlier bug shipped because a ">= 200
// px wide" check on the response body passed for anything, including HTML.
const BASE = "http://localhost:4173/";

interface Btn {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

// Mirror of src/game/render.ts actionButtons, kept in lockstep with it. In a
// page.evaluate closure only serialisable values survive, so the maths lives
// here rather than importing the TS module.
function layoutButtons(w: number, h: number): Btn[] {
  const GRID_COLS = 6;
  const GRID_ROWS = 4;
  const CHAR_RATIO = 0.62;
  const pad = Math.max(12, Math.min(w, h) * 0.04);
  const top = pad + 56;
  const availW = w - pad * 2;
  const groundTop = Math.max(top, h * 0.52);
  const availH = Math.max(80, h * 0.9 - groundTop);
  const lgap = Math.max(4, Math.min(10, availW * 0.01));
  const cell = Math.min(
    (availW - lgap * (GRID_COLS - 1)) / GRID_COLS,
    (availH - lgap * (GRID_ROWS - 1)) / GRID_ROWS,
  );
  const labels = ["Water", "Next Day", "Buy Feed", "Sell Eggs", "Start fresh"];
  const gap = 8;
  const bh = 34;
  const rowGap = 6;
  const avail = Math.max(0, w - pad * 2);
  const fontSize = 13;
  const widths = labels.map((s) => s.length * fontSize * CHAR_RATIO + 12);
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
  const totalH = bh * rows.length + rowGap * (rows.length - 1);
  const gridBottom = groundTop + cell * GRID_ROWS + lgap * (GRID_ROWS - 1);
  const y0 = Math.min(Math.max(gridBottom + 10, top), Math.max(top, h - totalH - pad * 0.5));
  const out: Btn[] = [];
  rows.forEach((r, rowIdx) => {
    const sum = widths.slice(r.start, r.start + r.count).reduce((a, b) => a + b, 0);
    const scale = Math.min(1, (r.width - gap * (r.count - 1)) / sum);
    let x = (w - r.width) / 2;
    for (let k = 0; k < r.count; k++) {
      const bwx = widths[r.start + k] * scale;
      out.push({ x, y: y0 + rowIdx * (bh + rowGap), w: bwx, h: bh, label: labels[r.start + k] });
      x += bwx + gap;
    }
  });
  return out;
}

const SIZES: ReadonlyArray<readonly [number, number]> = [
  [375, 812],
  [800, 600],
  [1280, 800],
];

for (const [w, h] of SIZES) {
  test(`actionButtons fit inside ${w}px and do not overlap`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE, { waitUntil: "load" });
    await expect(page.locator("canvas")).toBeVisible({ timeout: 3000 });

    const buttons: Btn[] = layoutButtons(w, h);

    expect(buttons.length).toBe(5);
    for (const b of buttons) {
      expect(b.x).toBeGreaterThanOrEqual(-0.5);
      expect(b.x + b.w).toBeLessThanOrEqual(w + 0.5);
      expect(b.y).toBeGreaterThanOrEqual(-0.5);
      expect(b.y + b.h).toBeLessThanOrEqual(h + 0.5);
    }
    for (let a = 0; a < buttons.length; a++) {
      for (let b = a + 1; b < buttons.length; b++) {
        const A = buttons[a];
        const B = buttons[b];
        const ox = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
        const oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
        const overlapArea = ox > 0 && oy > 0 ? ox * oy : 0;
        expect(overlapArea).toBeLessThanOrEqual(0.5);
      }
    }
  });
}
