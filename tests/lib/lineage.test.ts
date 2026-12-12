import { describe, expect, it } from "vitest";
import {
  ancestorsOf,
  drawWeighted,
  itemKeys,
  lineageSchema,
  matchPerson,
  nextSteps,
  people,
  studentsOf,
  styleQuestions,
  teachersOf,
  traceChallenges,
} from "@/lib/lineage";
import { testChart } from "../helpers/lineage";

const chart = testChart();

describe("lineage rules", () => {
  it("counts a two-way line in both directions", () => {
    expect(teachersOf(chart, "dee").sort()).toEqual(["cal", "eve"]);
    expect(studentsOf(chart, "dee")).toEqual(["eve"]);
  });

  it("follows a line back to its roots", () => {
    expect([...ancestorsOf(chart, "dee")].sort()).toEqual(["ana", "ben", "cal", "eve"]);
  });

  it("accepts only steps that still lead to the target", () => {
    expect(nextSteps(chart, ["ana"], "eve")).toEqual(["ben"]);
    // Going back the way you came is not a step.
    expect(nextSteps(chart, ["cal", "dee", "eve"], "cal")).toEqual([]);
  });

  it("offers only paths of three steps or more when the chart has them", () => {
    expect(traceChallenges(chart)).toEqual(
      expect.arrayContaining([{ from: "ana", to: "dee" }])
    );
    expect(traceChallenges(chart)).not.toContainEqual({ from: "ana", to: "ben" });
  });

  it("asks one question per style or title", () => {
    expect(styleQuestions(chart)).toEqual([
      { key: "style:river form", prompt: "Who taught River form?", answers: ["ana"] },
      { key: "style:master", prompt: "Who holds the title Master?", answers: ["dee"] },
    ]);
  });

  it("matches typed names without regard to case, accents or punctuation", () => {
    expect(matchPerson("  dee   ONO. ", people(chart))?.id).toBe("dee");
    expect(matchPerson("ray", people(chart))?.id).toBe("ana");
    expect(matchPerson("", people(chart))).toBeUndefined();
    expect(matchPerson("River form", people(chart))).toBeUndefined();
  });

  it("lists the keys progress can be saved under", () => {
    const keys = itemKeys(chart);
    expect(keys.has("person:ana")).toBe(true);
    expect(keys.has("link:dee>eve")).toBe(true);
    expect(keys.has("style:master")).toBe(true);
    expect(keys.has("link:ben>ana")).toBe(false);
  });

  it("draws distinct items", () => {
    expect(new Set(drawWeighted([1, 2, 3, 4], () => 1, 3)).size).toBe(3);
  });

  it("rejects a chart with a line to nowhere or from a style", () => {
    const broken = testChart();
    broken.edges[0].to = "nobody";
    expect(lineageSchema.safeParse(broken).success).toBe(false);

    const backwards = testChart();
    backwards.edges[0].from = "river";
    expect(lineageSchema.safeParse(backwards).success).toBe(false);
  });
});
