/**
 * A lineage chart: who taught whom, and who taught each style, form or title.
 * This module holds the chart's format and the rules of the practice activities.
 * It is used by both the server and the browser.
 */
import { z } from "zod";

const id = z.string().regex(/^[a-z0-9-]{1,40}$/);
const coordinate = z.number().min(-10000).max(10000);
const text = z.string().min(1).max(120);

const nodeSchema = z.object({
  id,
  name: text,
  // The name as broken into lines inside its shape.
  lines: z.array(text).min(1).max(8),
  kind: z.enum(["person", "style", "title"]),
  x: coordinate,
  y: coordinate,
  width: z.number().positive().max(2000),
  height: z.number().positive().max(2000),
  // Other spellings accepted as a typed answer, such as a surname.
  aliases: z.array(text).max(10).default([]),
});

const edgeSchema = z.object({
  // The teacher. For a style or title, the person who taught or holds it.
  from: id,
  // The student, or the style or title.
  to: id,
  twoWay: z.boolean().default(false),
  // SVG path data for the line as drawn.
  path: z.string().max(400).regex(/^[MLHVCSQTAZmlhvcsqtaz0-9 ,.-]+$/),
});

export const lineageSchema = z
  .object({
    viewBox: z.tuple([coordinate, coordinate, coordinate, coordinate]),
    nodes: z.array(nodeSchema).min(2).max(300),
    edges: z.array(edgeSchema).min(1).max(600),
  })
  .superRefine((chart, context) => {
    const kinds = new Map(chart.nodes.map((node) => [node.id, node.kind]));
    if (kinds.size !== chart.nodes.length) {
      context.addIssue({ code: "custom", message: "Node ids must be unique" });
    }
    for (const edge of chart.edges) {
      if (kinds.get(edge.from) !== "person" || !kinds.has(edge.to)) {
        context.addIssue({
          code: "custom",
          message: `Line ${edge.from} to ${edge.to} must start at a person and end at an existing node`,
        });
      }
    }
  });

export type LineageChartData = z.infer<typeof lineageSchema>;
export type LineageNode = LineageChartData["nodes"][number];

/** Where to read more about a node, and a picture of it. */
export interface LineageReference {
  link: { label: string; site: string; url: string };
  image?: {
    src: string;
    caption: string;
    // Whose picture it is, and the page it comes from.
    credit: string;
    // Named for freely licensed pictures, which require it.
    license?: string;
    source: string;
  };
}

export type LineageReferences = Record<string, LineageReference>;

/** Right and wrong answers so far, by item key. */
export type LineageStats = Record<
  string,
  { correct: number; incorrect: number }
>;

export const personKey = (personId: string) => `person:${personId}`;
export const linkKey = (from: string, to: string) => `link:${from}>${to}`;
export const styleKey = (name: string) => `style:${normalizeAnswer(name)}`;

export function people(chart: LineageChartData): LineageNode[] {
  return chart.nodes.filter((node) => node.kind === "person");
}

/** Every teacher and student pair. A two-way line counts in both directions. */
export function taughtLinks(
  chart: LineageChartData
): Array<{ from: string; to: string }> {
  const persons = new Set(people(chart).map((node) => node.id));
  return chart.edges
    .filter((edge) => persons.has(edge.to))
    .flatMap((edge) =>
      edge.twoWay
        ? [
            { from: edge.from, to: edge.to },
            { from: edge.to, to: edge.from },
          ]
        : [{ from: edge.from, to: edge.to }]
    );
}

export const teachersOf = (chart: LineageChartData, personId: string) =>
  taughtLinks(chart)
    .filter((link) => link.to === personId)
    .map((link) => link.from);

export const studentsOf = (chart: LineageChartData, personId: string) =>
  taughtLinks(chart)
    .filter((link) => link.from === personId)
    .map((link) => link.to);

/** Everyone a person's training comes from, however many steps back. */
export function ancestorsOf(
  chart: LineageChartData,
  personId: string
): Set<string> {
  const found = new Set<string>();
  const waiting = [personId];
  while (waiting.length > 0) {
    for (const teacher of teachersOf(chart, waiting.pop()!)) {
      if (teacher !== personId && !found.has(teacher)) {
        found.add(teacher);
        waiting.push(teacher);
      }
    }
  }
  return found;
}

/** The number of steps from one person to each person after them. */
function distancesFrom(
  chart: LineageChartData,
  start: string,
  avoid: ReadonlySet<string> = new Set()
): Map<string, number> {
  const distances = new Map([[start, 0]]);
  const queue = [start];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const student of studentsOf(chart, current)) {
      if (!distances.has(student) && !avoid.has(student)) {
        distances.set(student, distances.get(current)! + 1);
        queue.push(student);
      }
    }
  }
  return distances;
}

/**
 * The students of the last person on `path` through whom `target` can still be
 * reached without going back over the path. Any of them is a right answer.
 */
export function nextSteps(
  chart: LineageChartData,
  path: string[],
  target: string
): string[] {
  const visited = new Set(path);
  return studentsOf(chart, path[path.length - 1]).filter(
    (student) =>
      !visited.has(student) &&
      distancesFrom(chart, student, visited).has(target)
  );
}

export interface TraceChallenge {
  from: string;
  to: string;
}

/** Pairs far enough apart to be worth tracing. */
export function traceChallenges(chart: LineageChartData): TraceChallenge[] {
  const all = people(chart).flatMap((start) =>
    [...distancesFrom(chart, start.id)].map(([to, steps]) => ({
      from: start.id,
      to,
      steps,
    }))
  );
  const longest = Math.max(0, ...all.map((pair) => pair.steps));
  const shortest = Math.min(3, longest);
  return all
    .filter((pair) => pair.steps >= shortest && pair.steps <= 6 && pair.steps > 0)
    .map(({ from, to }) => ({ from, to }));
}

export interface StyleQuestion {
  key: string;
  prompt: string;
  // Ids of everyone who must be named.
  answers: string[];
}

/** One question per style or title. A name drawn twice is asked once. */
export function styleQuestions(chart: LineageChartData): StyleQuestion[] {
  const questions = new Map<string, StyleQuestion>();
  for (const node of chart.nodes) {
    if (node.kind === "person") continue;
    const who = chart.edges
      .filter((edge) => edge.to === node.id)
      .map((edge) => edge.from);
    if (who.length === 0) continue;

    const key = styleKey(node.name);
    const known = questions.get(key);
    const answers = [...new Set([...(known?.answers ?? []), ...who])];
    questions.set(key, {
      key,
      prompt:
        node.kind === "title"
          ? `Who holds the title ${node.name}?`
          : `Who taught ${node.name}?`,
      answers,
    });
  }
  return [...questions.values()];
}

/** Every key progress can be recorded under for this chart. */
export function itemKeys(chart: LineageChartData): Set<string> {
  return new Set([
    ...people(chart).map((node) => personKey(node.id)),
    ...taughtLinks(chart).map((link) => linkKey(link.from, link.to)),
    ...styleQuestions(chart).map((question) => question.key),
  ]);
}

/** Ignores capitals, accents, punctuation and extra spaces. */
export function normalizeAnswer(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The person a typed answer names, if it is one of `candidates`. */
export function matchPerson(
  typed: string,
  candidates: LineageNode[]
): LineageNode | undefined {
  const wanted = normalizeAnswer(typed);
  if (!wanted) return undefined;
  return candidates.find((node) =>
    [node.name, ...node.aliases].some(
      (name) => normalizeAnswer(name) === wanted
    )
  );
}

export function shuffle<T>(list: readonly T[]): T[] {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/** More likely the more often it was missed, as for flashcards. */
export function itemWeight(stats: LineageStats, key: string): number {
  const entry = stats[key];
  return Math.max(
    ((entry?.incorrect ?? 0) + 1) / ((entry?.correct ?? 0) + 1),
    0.1
  );
}

/** Draws `count` distinct items at random, favouring the ones often missed. */
export function drawWeighted<T>(
  items: readonly T[],
  weight: (item: T) => number,
  count: number
): T[] {
  return items
    .map((item) => ({ item, rank: Math.random() ** (1 / weight(item)) }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, count)
    .map((entry) => entry.item);
}
