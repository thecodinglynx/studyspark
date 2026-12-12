"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AnswerForm, type AnswerMode } from "@/components/lineage/answer-form";
import { LineageChart, type NodeTone } from "@/components/lineage/lineage-chart";
import {
  ancestorsOf,
  drawWeighted,
  itemWeight,
  linkKey,
  nextSteps,
  people,
  personKey,
  studentsOf,
  styleQuestions,
  taughtLinks,
  teachersOf,
  traceChallenges,
  type LineageChartData,
  type LineageReference,
  type LineageReferences,
  type LineageStats,
} from "@/lib/lineage";

export interface ActivityProps {
  chart: LineageChartData;
  stats: LineageStats;
  mode: AnswerMode;
  record: (key: string, correct: boolean) => void;
}

const nameOf = (chart: LineageChartData, id: string) =>
  chart.nodes.find((node) => node.id === id)?.name ?? id;

const names = (chart: LineageChartData, ids: string[]) =>
  ids.map((id) => nameOf(chart, id)).join(", ");

const sameSet = (given: string[], wanted: string[]) =>
  new Set(given).size === wanted.length &&
  wanted.every((id) => given.includes(id));

function Feedback({
  correct,
  children,
}: {
  correct: boolean;
  children: React.ReactNode;
}) {
  return (
    <p
      role="status"
      className={correct ? "text-emerald-300" : "text-rose-300"}
    >
      {correct ? "Correct. " : "Not quite. "}
      {children}
    </p>
  );
}

function Picture({ image }: { image: NonNullable<LineageReference["image"]> }) {
  // Some pictures are on other people's sites and can disappear.
  const [missing, setMissing] = useState(false);
  if (missing) return null;

  return (
    <figure className="w-28 shrink-0 sm:w-40">
      <Image
        src={image.src}
        alt={image.caption}
        width={160}
        height={200}
        unoptimized
        referrerPolicy="no-referrer"
        onError={() => setMissing(true)}
        className="h-36 w-28 rounded-xl bg-white object-contain sm:h-48 sm:w-40"
      />
      <figcaption className="mt-1 text-xs text-slate-400">
        {image.caption}
        <br />
        <a
          href={image.source}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-slate-200"
        >
          {image.license ? `${image.credit}, ${image.license}` : image.credit}
        </a>
      </figcaption>
    </figure>
  );
}

/** Tap a person or style to see how it connects. */
export function Explore({
  chart,
  references = {},
}: {
  chart: LineageChartData;
  references?: LineageReferences;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [wholeLine, setWholeLine] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  // On a phone the details cover the bottom of the screen. If that would hide
  // what was just tapped, scroll it into view above them.
  useEffect(() => {
    if (!selected || !window.matchMedia?.("(max-width: 639px)").matches) return;
    const tapped = document.querySelector(`[data-node="${selected}"]`);
    if (!tapped || !panel.current) return;
    const hidden =
      tapped.getBoundingClientRect().bottom -
      panel.current.getBoundingClientRect().top +
      12;
    if (hidden > 0) window.scrollBy({ top: hidden, behavior: "smooth" });
  }, [selected]);

  const node = chart.nodes.find((entry) => entry.id === selected);
  const isPerson = node?.kind === "person";
  const reference = node ? references[node.id] : undefined;

  const teachers = node && isPerson ? teachersOf(chart, node.id) : [];
  const students = node && isPerson ? studentsOf(chart, node.id) : [];
  const taughtBy = node
    ? chart.edges.filter((edge) => edge.to === node.id).map((edge) => edge.from)
    : [];
  const styles = node
    ? chart.edges
        .filter(
          (edge) =>
            edge.from === node.id &&
            chart.nodes.find((n) => n.id === edge.to)?.kind !== "person"
        )
        .map((edge) => edge.to)
    : [];

  const tones: Record<string, NodeTone> = {};
  const highlighted = new Set<string>();

  if (node) {
    for (const entry of chart.nodes) tones[entry.id] = "dim";
    if (isPerson && wholeLine) {
      const line = ancestorsOf(chart, node.id);
      for (const id of line) tones[id] = "ancestor";
      line.add(node.id);
      for (const link of taughtLinks(chart)) {
        if (line.has(link.from) && line.has(link.to)) {
          highlighted.add(`${link.from}>${link.to}`);
        }
      }
    } else if (isPerson) {
      for (const id of teachers) {
        tones[id] = "teacher";
        highlighted.add(`${id}>${node.id}`);
      }
      for (const id of students) {
        tones[id] = "student";
        highlighted.add(`${node.id}>${id}`);
      }
      for (const id of styles) {
        delete tones[id];
        highlighted.add(`${node.id}>${id}`);
      }
    } else {
      for (const id of taughtBy) {
        tones[id] = "teacher";
        highlighted.add(`${id}>${node.id}`);
      }
    }
    tones[node.id] = "selected";
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={panel}
        aria-live="polite"
        // Pinned to the bottom of a phone screen, so the name and picture stay
        // in sight wherever in the chart you tap. In place on wider screens.
        className={`border-white/5 p-4 text-sm text-slate-200 sm:static sm:max-h-none sm:rounded-2xl sm:border sm:bg-white/5 sm:shadow-none ${
          node
            ? "fixed inset-x-0 bottom-0 z-30 max-h-[50vh] overflow-y-auto rounded-t-2xl border-t bg-slate-900 shadow-2xl shadow-black"
            : "rounded-2xl border bg-white/5"
        }`}
      >
        {!node && <p>Tap a name or a style to see how it connects.</p>}
        {node && (
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
            <p className="text-lg font-semibold text-white">{node.name}</p>
            {isPerson ? (
              <dl className="mt-2 space-y-1">
                <div>
                  <dt className="inline text-blue-300">Taught by: </dt>
                  <dd className="inline">
                    {names(chart, teachers) || "nobody on this chart"}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-emerald-300">Taught: </dt>
                  <dd className="inline">
                    {names(chart, students) || "nobody on this chart"}
                  </dd>
                </div>
                {styles.length > 0 && (
                  <div>
                    <dt className="inline text-amber-300">
                      Styles and titles:{" "}
                    </dt>
                    <dd className="inline">{names(chart, styles)}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-2">
                {node.kind === "title" ? "Held by: " : "Taught by: "}
                {names(chart, taughtBy) || "not shown"}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {isPerson && (
                <Button
                  size="sm"
                  variant={wholeLine ? "primary" : "secondary"}
                  aria-pressed={wholeLine}
                  onClick={() => setWholeLine(!wholeLine)}
                >
                  Trace back to the roots
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                Clear
              </Button>
            </div>
            {reference ? (
              <p className="mt-3">
                <a
                  href={reference.link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-300 underline hover:text-blue-200"
                >
                  {reference.link.label} ({reference.link.site})
                </a>
                <span className="block text-xs text-slate-400">
                  Outside sources may differ from the school&apos;s chart. The
                  exam follows the chart.
                </span>
              </p>
            ) : (
              <p className="mt-3 text-xs text-slate-400">
                No outside article found. Ask your instructor.
              </p>
            )}
            </div>
            {reference?.image && (
              <Picture key={node.id} image={reference.image} />
            )}
          </div>
        )}
      </div>
      <LineageChart
        chart={chart}
        tones={tones}
        highlighted={node ? highlighted : undefined}
        onSelect={(entry) => setSelected(entry.id)}
      />
      {/* Room to scroll the end of the chart above the pinned details. */}
      {node && <div aria-hidden className="h-[50vh] sm:hidden" />}
    </div>
  );
}

/** Names are blanked out of the chart for the student to put back. */
export function FillChart({ chart, stats, mode, record }: ActivityProps) {
  const total = people(chart).length;
  const [blanks, setBlanks] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState<string | null>(null);

  const start = (count: number) => {
    const chosen = drawWeighted(
      people(chart),
      (node) => itemWeight(stats, personKey(node.id)),
      count
    )
      // Top to bottom, so the numbers can be found on the chart.
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((node) => node.id);
    setBlanks(chosen);
    setResults({});
    setActive(chosen[0]);
  };

  const answer = (given: string[]) => {
    const correct = given[0] === active;
    record(personKey(active!), correct);
    const next = { ...results, [active!]: correct };
    setResults(next);
    const after = blanks.indexOf(active!) + 1;
    setActive(
      [...blanks.slice(after), ...blanks.slice(0, after)].find(
        (id) => !(id in next)
      ) ?? null
    );
  };

  const answered = Object.keys(results).length;
  const last = blanks.filter((id) => id in results);
  const tones: Record<string, NodeTone> = {};
  const labels: Record<string, string> = {};
  blanks.forEach((id, index) => {
    if (id in results) {
      tones[id] = results[id] ? "correct" : "wrong";
    } else {
      tones[id] = id === active ? "selected" : "blank";
      labels[id] = `? ${index + 1}`;
    }
  });
  const sizes = [5, 10].filter((size) => size < total);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
        <span>Blank out:</span>
        {sizes.map((size) => (
          <Button key={size} size="sm" variant="secondary" onClick={() => start(size)}>
            {size} names
          </Button>
        ))}
        <Button size="sm" variant="secondary" onClick={() => start(total)}>
          All {total}
        </Button>
      </div>

      {blanks.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-white/5 p-4">
          <p className="text-sm text-slate-400">
            {answered} of {blanks.length} answered,{" "}
            {last.filter((id) => results[id]).length} correct
          </p>
          {active ? (
            <div className="mt-2 flex flex-col gap-3">
              <p className="text-white">
                Who goes in box {blanks.indexOf(active) + 1}?
              </p>
              <AnswerForm
                key={active}
                chart={chart}
                mode={mode}
                answers={[active]}
                onAnswer={answer}
              />
            </div>
          ) : (
            <p className="mt-2 text-white">
              Done. Names in red are the ones to review.
            </p>
          )}
        </div>
      )}

      {blanks.length > 0 && (
        <LineageChart
          chart={chart}
          tones={tones}
          labels={labels}
          clickable={(node) => blanks.includes(node.id) && !(node.id in results)}
          onSelect={(node) => setActive(node.id)}
        />
      )}
    </div>
  );
}

/** Build the chain of teachers and students between two people. */
export function TracePath({ chart, stats, mode, record }: ActivityProps) {
  const [challenges] = useState(() => traceChallenges(chart));
  // Favour pairs that start with links often missed.
  const draw = () =>
    drawWeighted(
      challenges,
      ({ from, to }) =>
        Math.max(
          ...nextSteps(chart, [from], to).map((next) =>
            itemWeight(stats, linkKey(from, next))
          )
        ),
      1
    )[0];

  const [challenge, setChallenge] = useState(draw);
  const [path, setPath] = useState<string[]>(() =>
    challenge ? [challenge.from] : []
  );
  const [message, setMessage] = useState<{
    correct: boolean;
    text: string;
  } | null>(null);
  const [turn, setTurn] = useState(0);

  if (!challenge) {
    return <p className="text-slate-300">This chart has no paths to trace.</p>;
  }

  const current = path[path.length - 1];
  const done = current === challenge.to;
  const valid = done ? [] : nextSteps(chart, path, challenge.to);

  const answer = (given: string[]) => {
    const correct = valid.includes(given[0]);
    const step = correct ? given[0] : valid[0];
    record(linkKey(current, step), correct);
    setMessage({
      correct,
      text: `${nameOf(chart, current)} taught ${nameOf(chart, step)}.`,
    });
    setPath([...path, step]);
    setTurn(turn + 1);
  };

  const restart = () => {
    const next = draw();
    setChallenge(next);
    setPath([next.from]);
    setMessage(null);
    setTurn(turn + 1);
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-white/5 bg-white/5 p-4">
      <p className="text-white">
        Trace the line from <strong>{nameOf(chart, challenge.from)}</strong> to{" "}
        <strong>{nameOf(chart, challenge.to)}</strong>.
      </p>
      <ol className="list-inside list-decimal text-slate-200">
        {path.map((id) => (
          <li key={id}>{nameOf(chart, id)}</li>
        ))}
      </ol>
      {message && (
        <Feedback correct={message.correct}>{message.text}</Feedback>
      )}
      {!done && (
        <>
          <p className="text-sm text-slate-300">
            Who did {nameOf(chart, current)} teach, on the way there?
          </p>
          <AnswerForm
            key={turn}
            chart={chart}
            mode={mode}
            answers={[valid[0]]}
            alsoRight={studentsOf(chart, current)}
            onAnswer={answer}
          />
        </>
      )}
      {done && <p className="text-white">You reached the end of the line.</p>}
      <Button variant={done ? "primary" : "ghost"} onClick={restart}>
        New path
      </Button>
    </div>
  );
}

const ROUND = 10;

/** Who taught each style and form, and who holds each title. */
export function StyleOrigins({ chart, stats, mode, record }: ActivityProps) {
  const [all] = useState(() => styleQuestions(chart));
  const draw = () =>
    drawWeighted(all, (question) => itemWeight(stats, question.key), ROUND);

  const [queue, setQueue] = useState(draw);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [round, setRound] = useState(0);

  if (all.length === 0) {
    return <p className="text-slate-300">This chart has no styles.</p>;
  }

  const question = queue[index];

  const answer = (given: string[]) => {
    const correct = sameSet(given, question.answers);
    record(question.key, correct);
    setResult(correct);
    if (correct) setScore(score + 1);
  };

  const next = () => {
    setIndex(index + 1);
    setResult(null);
  };

  const restart = () => {
    setQueue(draw());
    setIndex(0);
    setScore(0);
    setResult(null);
    setRound(round + 1);
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-white/5 bg-white/5 p-4">
      {question ? (
        <>
          <p className="text-sm text-slate-400">
            Question {index + 1} of {queue.length}
          </p>
          <p className="text-lg text-white">{question.prompt}</p>
          {result === null ? (
            <AnswerForm
              key={`${round}:${question.key}`}
              chart={chart}
              mode={mode}
              answers={question.answers}
              onAnswer={answer}
            />
          ) : (
            <>
              <Feedback correct={result}>
                {names(chart, question.answers)}
              </Feedback>
              <Button autoFocus onClick={next}>
                Next
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <p className="text-lg text-white">
            {score} of {queue.length} correct
          </p>
          <Button onClick={restart}>Another round</Button>
        </>
      )}
    </div>
  );
}
