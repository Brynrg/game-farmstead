import { test, expect } from "@playwright/test";

// The earlier incident: the build shipped without its images, and a length
// check passed because `vite preview` returns index.html for unknown paths.
// Assert the real content-type instead — HTML for a missing file must not
// satisfy this test.
const BASE = "http://localhost:4173/";

test.describe("built asset serving", () => {
  for (const asset of ["assets/farm-bg.png", "assets/hen.png"]) {
    test(`${asset} is served as image/png`, async ({ request }) => {
      const response = await request.get(`${BASE}${asset}`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
      expect((await response.body()).length).toBeGreaterThan(1000);
    });
  }
});
