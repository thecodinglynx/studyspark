import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kenpoChart, kenpoReferences } from "@/lib/kenpo-chart";

describe("built-in references", () => {
  it("belong to the chart, link to secure pages and have their pictures", () => {
    const ids = new Set(kenpoChart.nodes.map((node) => node.id));
    for (const [id, { link, image }] of Object.entries(kenpoReferences)) {
      expect(ids.has(id), id).toBe(true);
      expect(link.url, id).toMatch(/^https:\/\//);
      if (image) {
        // Our own copies are only of freely licensed pictures.
        if (image.src.startsWith("/")) {
          expect(existsSync(`public${image.src}`), image.src).toBe(true);
          expect(image.license, id).toBeTruthy();
        } else {
          expect(image.src, id).toMatch(/^https:\/\//);
        }
        expect(image.credit, id).toBeTruthy();
      }
    }
  });
});
