"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";

interface LineagePanelProps {
  subjectId: string;
  hasChart: boolean;
  canEdit: boolean;
}

/** The subject page's way into the lineage activities. */
export function LineagePanel({
  subjectId,
  hasChart,
  canEdit,
}: LineagePanelProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (init: RequestInit) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/subjects/${subjectId}/lineage`, init);
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setError(body?.error ?? "Could not update the chart");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    await send({
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: await file.text(),
    });
    // So that choosing the same file again is noticed.
    input.value = "";
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white">Lineage chart</h2>
      {hasChart && (
        <>
          <p className="text-sm text-slate-400">
            Explore the chart, fill it in, trace paths and match styles to their
            teachers.
          </p>
          <Button asChild>
            <Link href={`/subjects/${subjectId}/lineage`}>Practice lineage</Link>
          </Button>
        </>
      )}
      {canEdit && (
        <>
          <label className="flex flex-col gap-2 text-sm text-slate-400">
            {hasChart ? "Replace the chart file" : "Add a chart file"}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={upload}
            />
          </label>
          {hasChart && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => send({ method: "DELETE" })}
            >
              Remove chart
            </Button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
