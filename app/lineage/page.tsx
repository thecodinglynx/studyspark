import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { userMayUseLineage } from "@/lib/lineage-access.server";
import { prisma } from "@/lib/prisma";
import { TopNav } from "@/components/top-nav";
import { LineagePractice } from "@/components/lineage/lineage-practice";
import { kenpoChart, kenpoReferences } from "@/lib/kenpo-chart";
import type { LineageStats } from "@/lib/lineage";

export default async function LineagePage() {
  const session = await getCurrentSession();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (!(await userMayUseLineage(session.user.id))) {
    redirect("/dashboard");
  }

  const rows = await prisma.lineageProgress.findMany({
    where: { userId: session.user.id },
  });
  const stats: LineageStats = Object.fromEntries(
    rows.map((row) => [
      row.itemKey,
      { correct: row.correctCount, incorrect: row.incorrectCount },
    ])
  );

  return (
    <main className="min-h-screen">
      <TopNav />
      <section className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-24 pt-12">
        <h1 className="text-3xl font-semibold text-white">Kenpo lineage</h1>
        <LineagePractice
          chart={kenpoChart}
          references={kenpoReferences}
          initialStats={stats}
        />
      </section>
    </main>
  );
}
