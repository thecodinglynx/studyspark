"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Explore,
  FillChart,
  StyleOrigins,
  TracePath,
} from "@/components/lineage/activities";
import type { AnswerMode } from "@/components/lineage/answer-form";
import {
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

  const props = { chart, stats, mode, record };

  return (
    <div className="flex flex-col gap-3">
      {/* One compact row, so the chart starts near the top of a phone. */}
      <div className="flex rounded-full border border-slate-800 bg-slate-900 p-1 sm:self-start">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={`flex-1 whitespace-nowrap rounded-full px-2 py-1.5 text-xs font-medium sm:px-4 sm:text-sm ${
              tab === entry.id
                ? "bg-blue-500 text-white"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            {entry.label}
          </button>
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
          Pick from names (easier than the exam)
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
