"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { FlipCard } from "@/components/flip-card";
import { Button } from "@/components/ui/button";
import {
  buildSession,
  getSessionSizeOptions,
  type StudyCard,
} from "@/lib/study-session";

// The most one answer can add to the study time, so that a tab left open while
// away from the desk is not counted as studying.
const MAX_MS_PER_ANSWER = 2 * 60_000;

// True in the browser, false while the server builds the page. See below.
const subscribeNever = () => () => {};

interface SubjectStudyProps {
  subjectId: string;
  cards: StudyCard[];
  studyGoal: number;
  canEditCards?: boolean;
}

export function SubjectStudy({
  subjectId,
  cards,
  studyGoal,
  canEditCards = false,
}: SubjectStudyProps) {
  const router = useRouter();
  // The first card is drawn at random, so the server and the browser would
  // pick different ones. The card is only drawn once the page is in the
  // browser, which avoids a mismatch between the two.
  const inBrowser = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  const initialSessionSize =
    cards.length === 0 ? 0 : Math.min(10, cards.length);
  const [, startRefresh] = useTransition();
  const [sessionSize, setSessionSize] = useState<number>(initialSessionSize);
  const [sessionQueue, setSessionQueue] = useState<StudyCard[]>(
    () => buildSession(cards, initialSessionSize).cards
  );
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Time spent studying this run, and when the run started or was last answered.
  const activeMsRef = useRef(0);
  const lastActionRef = useRef<number | null>(null);
  const [sessionSaved, setSessionSaved] = useState(false);
  const [repeatIncorrect, setRepeatIncorrect] = useState(false);
  const [cardTallies, setCardTallies] = useState<
    Record<string, { correct: number; incorrect: number }>
  >({});

  const cardsSignature = useMemo(
    () =>
      cards
        .map((card) =>
          [
            card.id,
            card.prompt,
            card.answer,
            card.stats?.correctCount ?? 0,
            card.stats?.incorrectCount ?? 0,
          ].join(":")
        )
        .join("|"),
    [cards]
  );
  const previousSignatureRef = useRef<string | null>(null);
  // A finished run is saved once on its own. If that fails, the Save button
  // stays so it can be retried by hand rather than looping.
  const autoSaveTriedRef = useRef(false);

  const resetForNewRun = useCallback(
    (desiredCount: number = sessionSize) => {
      const { cards: nextCards, size } = buildSession(cards, desiredCount);
      setSessionQueue(nextCards);
      setSessionSize(size);
      setCorrectCount(0);
      setIncorrectCount(0);
      setCompleted(false);
      activeMsRef.current = 0;
      lastActionRef.current = Date.now();
      setSessionSaved(false);
      autoSaveTriedRef.current = false;
      setCardTallies({});
      return size;
    },
    [cards, sessionSize]
  );

  // The two effects below rebuild the run when the deck or the chosen size
  // changes. They predate the set-state-in-effect rule; restructuring them is
  // a behaviour change that deserves its own piece of work.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (previousSignatureRef.current === cardsSignature) {
      return;
    }
    previousSignatureRef.current = cardsSignature;

    // Saving a run refreshes the page, which changes the card stats. Do not
    // throw away the finished screen when that happens; "Start new run" picks
    // up the latest cards itself.
    if (completed) {
      return;
    }

    if (cards.length === 0) {
      if (sessionSize !== 0) {
        setSessionSize(0);
        return;
      }
      resetForNewRun(0);
      return;
    }

    const fallbackSize = Math.min(10, cards.length) || cards.length;
    const normalizedSize =
      sessionSize <= 0 ? fallbackSize : Math.min(sessionSize, cards.length);

    if (normalizedSize !== sessionSize) {
      setSessionSize(normalizedSize);
      return;
    }

    resetForNewRun(normalizedSize);
  }, [cardsSignature, sessionSize, cards.length, completed, resetForNewRun]);

  const hasActiveProgress =
    !completed && (correctCount > 0 || incorrectCount > 0);

  useEffect(() => {
    if (completed) {
      return;
    }

    if (cards.length === 0) {
      resetForNewRun(0);
      return;
    }

    if (hasActiveProgress) {
      return;
    }

    const normalizedSize = Math.min(sessionSize, cards.length);

    if (normalizedSize <= 0) {
      const fallbackSize = Math.min(10, cards.length) || cards.length;
      if (sessionSize !== fallbackSize) {
        setSessionSize(fallbackSize);
      } else {
        resetForNewRun(fallbackSize);
      }
      return;
    }

    if (normalizedSize !== sessionSize) {
      setSessionSize(normalizedSize);
      return;
    }

    resetForNewRun(normalizedSize);
  }, [sessionSize, hasActiveProgress, cards.length, completed, resetForNewRun]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const sessionSizeOptions = useMemo(
    () => getSessionSizeOptions(cards.length),
    [cards.length]
  );

  const handleSessionSizeSelect = useCallback(
    (nextSize: number) => {
      if (cards.length === 0 || hasActiveProgress) {
        return;
      }
      resetForNewRun(nextSize);
    },
    [cards.length, hasActiveProgress, resetForNewRun]
  );

  const currentCard = sessionQueue[0];
  const totalCards = sessionSize;
  const cardsRemaining = sessionQueue.length;
  const cardsCompleted = Math.max(0, totalCards - cardsRemaining);
  const currentCardNumber =
    cardsRemaining > 0
      ? Math.min(totalCards - cardsRemaining + 1, totalCards)
      : totalCards;

  const progressPercent = useMemo(() => {
    if (totalCards === 0) return 0;
    const completedCount = Math.min(cardsCompleted, totalCards);
    return Math.round((completedCount / totalCards) * 100);
  }, [cardsCompleted, totalCards]);

  async function recordResult(isCorrect: boolean) {
    if (completed) return;
    const cardId = currentCard?.id;
    if (!cardId) {
      return;
    }

    const now = Date.now();
    activeMsRef.current += Math.min(
      now - (lastActionRef.current ?? now),
      MAX_MS_PER_ANSWER
    );
    lastActionRef.current = now;

    setCardTallies((previous) => {
      const existing = previous[cardId] ?? { correct: 0, incorrect: 0 };
      const next = {
        correct: existing.correct + (isCorrect ? 1 : 0),
        incorrect: existing.incorrect + (isCorrect ? 0 : 1),
      };
      return {
        ...previous,
        [cardId]: next,
      };
    });

    if (isCorrect) {
      setCorrectCount((prev: number) => prev + 1);
    } else {
      setIncorrectCount((prev: number) => prev + 1);
    }

    // Reorder queue: drop completed cards, optionally cycle missed ones to the back.
    setSessionQueue((previous) => {
      if (previous.length === 0) {
        return previous;
      }

      const [first, ...rest] = previous;
      const nextQueue = isCorrect || !repeatIncorrect ? rest : [...rest, first];

      if (nextQueue.length === 0) {
        setCompleted(true);
      }

      return nextQueue;
    });
  }

  async function saveSession() {
    autoSaveTriedRef.current = true;
    setSaving(true);
    setError(null);

    // Between 1 minute and the most the server accepts for one session.
    const durationMin = Math.min(
      1440,
      Math.max(1, Math.round(activeMsRef.current / 60_000))
    );

    try {
      const response = await fetch(`/api/subjects/${subjectId}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          correct: correctCount,
          incorrect: incorrectCount,
          durationMin,
          cardCount: cardsCompleted,
          cards: Object.entries(cardTallies).map(([cardId, tallies]) => ({
            cardId,
            correct: tallies.correct,
            incorrect: tallies.incorrect,
          })),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Failed to save session");
      }

      startRefresh(() => {
        router.refresh();
      });
      setSessionSaved(true);
      setCardTallies({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setSaving(false);
    }
  }

  // Save the run as soon as the last card is answered, however big the run was.
  useEffect(() => {
    if (completed && !sessionSaved && !saving && !autoSaveTriedRef.current) {
      void saveSession();
    }
    // saveSession reads the latest state each render; only the finish matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completed]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-slate-400">
            Study session
          </p>
          <h2 className="text-2xl font-semibold text-white">
            {completed
              ? "Session complete"
              : totalCards === 0
              ? "No cards available"
              : `Card ${currentCardNumber} of ${totalCards}`}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2 text-sm text-slate-300 sm:gap-3">
          <span className="flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-emerald-300">
            {correctCount} correct
          </span>
          <span className="flex items-center gap-2 rounded-full bg-rose-500/10 px-3 py-1 text-rose-300">
            {incorrectCount} incorrect
          </span>
          <span className="flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1 text-blue-300">
            {progressPercent}%
          </span>
        </div>
      </header>

      <div className="rounded-3xl border border-white/5 bg-white/5 p-4">
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-400">
              Session setup
            </p>
            <p className="text-sm text-slate-300">
              Practicing {totalCards} of {cards.length} cards this run.
            </p>
          </div>
          <div className="flex flex-col gap-5 text-sm text-slate-300">
            <div className="flex flex-col gap-2">
              <span className="font-medium text-slate-200">Cards this run</span>
              {cards.length > 1 && sessionSizeOptions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {sessionSizeOptions.map((option) => {
                    const isSelected = sessionSize === option;
                    return (
                      <Button
                        key={`session-size-${option}`}
                        type="button"
                        size="sm"
                        variant={isSelected ? "primary" : "secondary"}
                        aria-pressed={isSelected}
                        onClick={() => handleSessionSizeSelect(option)}
                        disabled={cards.length === 0 || hasActiveProgress}
                      >
                        {option}
                      </Button>
                    );
                  })}
                  <Button
                    key="session-size-all"
                    type="button"
                    size="sm"
                    variant={
                      sessionSize === cards.length ? "primary" : "secondary"
                    }
                    aria-pressed={sessionSize === cards.length}
                    onClick={() => handleSessionSizeSelect(cards.length)}
                    disabled={cards.length === 0 || hasActiveProgress}
                  >
                    All ({cards.length})
                  </Button>
                </div>
              )}
              {cards.length === 1 && (
                <span className="text-xs text-slate-400">
                  Only one card available. We&apos;ll include it every run.
                </span>
              )}
              {cards.length === 0 && (
                <span className="text-xs text-slate-400">
                  Add cards to start practicing.
                </span>
              )}
              {cards.length > 1 && (
                <span className="text-xs text-slate-400">
                  {hasActiveProgress
                    ? "Finish this run to adjust the session size."
                    : "Choose a preset or pick All to study the whole subject."}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <span className="font-medium text-slate-200">
                Repeat missed cards
              </span>
              <Button
                type="button"
                size="sm"
                variant={repeatIncorrect ? "primary" : "secondary"}
                aria-pressed={repeatIncorrect}
                onClick={() => setRepeatIncorrect((prev) => !prev)}
                disabled={hasActiveProgress}
                className="self-start px-4"
              >
                {repeatIncorrect ? "Enabled" : "Disabled"}
              </Button>
              <span className="text-xs text-slate-400">
                {hasActiveProgress
                  ? "Finish this run to change this setting."
                  : "Keep incorrect cards in the queue until they are answered correctly."}
              </span>
            </div>
          </div>
        </div>
      </div>

      {totalCards === 0 && (
        <p className="text-sm text-slate-400">
          {canEditCards
            ? "No cards yet. Use the card manager below to add your first one."
            : "No cards yet. Ask the owner to add some."}
        </p>
      )}

      {totalCards > 0 && !completed && currentCard && (
        inBrowser ? (
          <FlipCard
            key={currentCard.id}
            className="mt-4"
            front={<span>{currentCard.prompt}</span>}
            back={<span>{currentCard.answer}</span>}
          />
        ) : (
          <div className="mt-4 min-h-[220px] rounded-3xl bg-white/5 sm:h-64" aria-hidden="true" />
        )
      )}

      {completed && (
        <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/10 p-6 text-emerald-200">
          <h3 className="text-lg font-semibold">Great work!</h3>
          <p className="mt-2 text-sm">
            You completed {cardsCompleted}{" "}
            {cardsCompleted === 1 ? "card" : "cards"} this run ({correctCount}{" "}
            correct, {incorrectCount} incorrect).{" "}
            {sessionSaved
              ? "Your stats are updated."
              : saving
              ? "Saving your session…"
              : "Your session could not be saved yet. Try saving it again."}
          </p>
          {studyGoal > 0 && (
            <p className="mt-2 text-sm">
              Study goal: {studyGoal} → progress {correctCount}/{studyGoal}
            </p>
          )}
          {sessionSaved && (
            <p className="mt-3 text-sm text-emerald-100">
              Session saved automatically. Start a new run whenever you&apos;re ready.
            </p>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Button
          type="button"
          size="lg"
          variant="secondary"
          onClick={() => recordResult(false)}
          disabled={completed || totalCards === 0}
        >
          Mark incorrect
        </Button>
        <Button
          type="button"
          size="lg"
          onClick={() => recordResult(true)}
          disabled={completed || totalCards === 0}
        >
          Mark correct
        </Button>
        {completed && error && !sessionSaved && (
          <Button type="button" size="lg" loading={saving} onClick={saveSession}>
            Try saving again
          </Button>
        )}
        {completed && (
          <Button
            type="button"
            size="lg"
            variant="ghost"
            onClick={() => {
              resetForNewRun();
            }}
            disabled={saving}
          >
            Start new run
          </Button>
        )}
      </div>
    </div>
  );
}
