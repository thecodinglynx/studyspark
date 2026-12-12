import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TopNav } from "@/components/top-nav";
import { LineagePractice } from "@/components/lineage/lineage-practice";
import { lineageSchema, type LineageStats } from "@/lib/lineage";

export default async function LineagePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getCurrentSession();
  if (!session?.user?.id) {
    redirect("/login");
  }
  const userId = session.user.id;

  const subject = await prisma.subject.findFirst({
    where: {
      id,
      OR: [{ ownerId: userId }, { shares: { some: { userId } } }],
    },
    select: {
      title: true,
      lineageChart: { select: { data: true } },
      lineageProgress: { where: { userId } },
    },
  });
  if (!subject) {
    redirect("/dashboard");
  }

  const chart = lineageSchema.safeParse(subject.lineageChart?.data);
  if (!chart.success) {
    notFound();
  }

  const stats: LineageStats = Object.fromEntries(
    subject.lineageProgress.map((row) => [
      row.itemKey,
      { correct: row.correctCount, incorrect: row.incorrectCount },
    ])
  );

  return (
    <main className="min-h-screen">
      <TopNav />
      <section className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-24 pt-12">
        <div>
          <Link
            href={`/subjects/${id}`}
            className="text-sm text-slate-400 hover:text-slate-200"
          >
            ← Back to {subject.title}
          </Link>
          <h1 className="mt-3 text-3xl font-semibold text-white">Lineage</h1>
        </div>
        <LineagePractice
          subjectId={id}
          chart={chart.data}
          initialStats={stats}
        />
      </section>
    </main>
  );
}
