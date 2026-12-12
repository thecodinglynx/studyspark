"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  matchPerson,
  people,
  shuffle,
  type LineageChartData,
} from "@/lib/lineage";

export type AnswerMode = "type" | "pick";

/** The right answers mixed with a few other names. */
function buildChoices(
  chart: LineageChartData,
  answers: string[],
  exclude: string[]
) {
  const skip = new Set([...answers, ...exclude]);
  const others = shuffle(
    people(chart).filter((node) => !skip.has(node.id))
  ).slice(0, 4);
  const right = people(chart).filter((node) => answers.includes(node.id));
  return shuffle([...right, ...others]);
}

interface AnswerFormProps {
  chart: LineageChartData;
  mode: AnswerMode;
  // Every one of these has to be named.
  answers: string[];
  // People never offered as a wrong choice, because they are right too.
  alsoRight?: string[];
  // Receives the ids named. An answer that names nobody is left out.
  onAnswer: (given: string[]) => void;
}

/** Give it a `key` per question, so each question starts empty. */
export function AnswerForm({
  chart,
  mode,
  answers,
  alsoRight = [],
  onAnswer,
}: AnswerFormProps) {
  const [typed, setTyped] = useState<string[]>(() => answers.map(() => ""));
  const [picked, setPicked] = useState<string[]>([]);
  const [choices] = useState(() => buildChoices(chart, answers, alsoRight));
  const several = answers.length > 1;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const everyone = people(chart);
    onAnswer(
      typed.flatMap((value) => {
        const match = matchPerson(value, everyone);
        return match ? [match.id] : [];
      })
    );
  };

  const pick = (personId: string) => {
    const next = picked.includes(personId)
      ? picked.filter((entry) => entry !== personId)
      : [...picked, personId];
    setPicked(next);
    if (next.length === answers.length) onAnswer(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {several && (
        <p className="text-sm text-slate-400">Name {answers.length} people.</p>
      )}
      {mode === "type" ? (
        <form onSubmit={submit} className="flex flex-col gap-2">
          {typed.map((value, index) => (
            <input
              key={index}
              aria-label={several ? `Name ${index + 1}` : "Name"}
              value={value}
              autoFocus={index === 0}
              autoComplete="off"
              onChange={(event) =>
                setTyped(
                  typed.map((entry, at) =>
                    at === index ? event.target.value : entry
                  )
                )
              }
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-slate-100"
            />
          ))}
          <div className="flex gap-2">
            <Button type="submit" disabled={typed.some((v) => !v.trim())}>
              Check
            </Button>
            <Button variant="ghost" onClick={() => onAnswer([])}>
              I don&apos;t know
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {choices.map((node) => (
            <Button
              key={node.id}
              variant={picked.includes(node.id) ? "primary" : "secondary"}
              aria-pressed={picked.includes(node.id)}
              onClick={() => pick(node.id)}
            >
              {node.name}
            </Button>
          ))}
          <Button variant="ghost" onClick={() => onAnswer([])}>
            I don&apos;t know
          </Button>
        </div>
      )}
    </div>
  );
}
