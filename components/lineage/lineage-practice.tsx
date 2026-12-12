"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  Explore,
  FillChart,
  StyleOrigins,
  TracePath,
} from "@/components/lineage/activities";
import type { AnswerMode } from "@/components/lineage/answer-form";
import {
  itemKeys,
  type LineageChartData,
  type LineageReferences,
  type LineageStats,
} from "@/lib/lineage";

const TABS = [
  { id: "explore", label: "Explore" },
  { id: "fill", label: "Fill the chart" },
  { id: "trace", label: "Trace a path" },
  { id: "styles", label: "Style origins" },
] as const;

type Tab = (typeof TABS)[number]["id"];

// True in the browser, false while the server builds the page.
const subscribeNever = () => () => {};

interface LineagePracticeProps {
  chart: LineageChartData;
  initialStats: LineageStats;
  references?: LineageReferences;
}

export function LineagePractice({
  chart,
  initialStats,
  references,
}: LineagePracticeProps) {
  // Questions are drawn at random, so they are only drawn in the browser.
  const inBrowser = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  const [tab, setTab] = useState<Tab>("explore");
  const [mode, setMode] = useState<AnswerMode>("type");
  const [stats, setStats] = useState(initialStats);
  const [saveFailed, setSaveFailed] = useState(false);

  const record = (key: string, correct: boolean) => {
    setStats((current) => {
      const entry = current[key] ?? { correct: 0, incorrect: 0 };
      return {
        ...current,
        [key]: {
          correct: entry.correct + (correct ? 1 : 0),
          incorrect: entry.incorrect + (correct ? 0 : 1),
        },
      };
    });

    fetch("/api/lineage/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, correct }),
    })
      .then((response) => setSaveFailed(!response.ok))
      .catch(() => setSaveFailed(true));
  };

  // A fact counts as known once it has been right more often than wrong.
  const keys = [...itemKeys(chart)];
  const known = keys.filter(
    (key) => (stats[key]?.correct ?? 0) > (stats[key]?.incorrect ?? 0)
  ).length;

  const props = { chart, stats, mode, record };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-slate-300">
          {known} of {keys.length} facts known
        </p>
        <progress
          aria-label="Facts known"
          value={known}
          max={keys.length}
          className="h-2 w-full"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((entry) => (
          <Button
            key={entry.id}
            variant={tab === entry.id ? "primary" : "secondary"}
            aria-pressed={tab === entry.id}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </Button>
        ))}
      </div>

      {tab !== "explore" && (
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={mode === "pick"}
            onChange={(event) =>
              setMode(event.target.checked ? "pick" : "type")
            }
          />
          Show names to pick from (easier than the written exam)
        </label>
      )}

      {saveFailed && (
        <p role="alert" className="text-sm text-rose-300">
          Your last answer could not be saved. Check your connection.
        </p>
      )}

      {inBrowser && (
        <>
          {tab === "explore" && <Explore chart={chart} references={references} />}
          {tab === "fill" && <FillChart {...props} />}
          {tab === "trace" && <TracePath {...props} />}
          {tab === "styles" && <StyleOrigins {...props} />}
        </>
      )}
    </div>
  );
}
