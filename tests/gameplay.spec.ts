import { test, expect } from "@playwright/test";
import { freshState, plantCrop } from "../src/game/logic.ts";

test.describe === undefined; // noop guard so import is always used

test.describe("Farmstead logic", () => {
  test("freshState starts Spring day 1 with coins and a hen", () => {
    const s = freshState();
    expect(s.season).toBe(0);
    expect(s.day).toBe(1);
    expect(s.year).toBe(1);
    expect(s.coins).toBe(60);
    expect(s.hens).toBe(1);
    expect(s.plots.length).toBe(24);
  });

  test("planting a crop deducts the seed cost once", () => {
    const s = freshState();
    plantCrop(s, 0, 0); // Wheat costs 8
    expect(s.coins).toBe(52);
    expect(s.plots[0].crop).toBe(0);
    expect(s.plots[0].stage).toBe(0);
  });

  test("cannot plant without coins or onto an occupied plot", () => {
    const s = freshState();
    s.coins = 5; // Wheat costs 8
    plantCrop(s, 0, 0);
    expect(s.plots[0].crop).toBe(-1);

    s.coins = 100;
    plantCrop(s, 1, 1);
    plantCrop(s, 1, 2); // occupied -> second plant is a no-op
    expect(s.plots[1].crop).toBe(1);
  });

  test("feed economy starts sane for MVP", () => {
    const s = freshState();
    expect(s.feed).toBeGreaterThanOrEqual(0);
    expect(s.hens).toBe(1);
  });
});
