import { lineageSchema } from "@/lib/lineage";

const box = (id: string, name: string, x: number, y: number, kind = "person") => ({
  id,
  name,
  lines: [name],
  kind,
  x,
  y,
  width: 100,
  height: 40,
});

/**
 * A made-up lineage: Ana taught Ben, Ben taught Cal, Cal taught Dee, and Eve
 * and Dee taught each other. Ana created "River form"; Dee holds a title.
 */
export const testChart = () =>
  lineageSchema.parse({
    viewBox: [0, 0, 600, 400],
    nodes: [
      { ...box("ana", "Ana Ray", 0, 0), aliases: ["Ray"] },
      box("ben", "Ben Sato", 0, 80),
      box("cal", "Cal Ito", 0, 160),
      box("dee", "Dee Öno", 0, 240),
      box("eve", "Eve Lim", 200, 240),
      box("river", "River form", 200, 0, "style"),
      box("master", "Master", 200, 320, "title"),
    ],
    edges: [
      { from: "ana", to: "ben", path: "M50,40 V80" },
      { from: "ben", to: "cal", path: "M50,120 V160" },
      { from: "cal", to: "dee", path: "M50,200 V240" },
      { from: "eve", to: "dee", twoWay: true, path: "M200,260 H100" },
      { from: "ana", to: "river", path: "M100,20 H200" },
      { from: "dee", to: "master", path: "M100,280 L200,340" },
    ],
    notes: [{ lines: ["A side note"], x: 300, y: 100 }],
  });
