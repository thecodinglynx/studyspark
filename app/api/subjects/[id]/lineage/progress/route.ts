import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { itemKeys, lineageSchema } from "@/lib/lineage";

const bodySchema = z.object({
  key: z.string().min(1).max(200),
  correct: z.boolean(),
});

/** Records one answer for the signed-in user. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const subject = await prisma.subject.findFirst({
    where: {
      id,
      OR: [{ ownerId: userId }, { shares: { some: { userId } } }],
    },
    select: { lineageChart: { select: { data: true } } },
  });
  if (!subject) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const chart = lineageSchema.safeParse(subject.lineageChart?.data);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (
    !chart.success ||
    !parsed.success ||
    !itemKeys(chart.data).has(parsed.data.key)
  ) {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const { key, correct } = parsed.data;
  const counts = {
    correctCount: correct ? 1 : 0,
    incorrectCount: correct ? 0 : 1,
  };
  await prisma.lineageProgress.upsert({
    where: {
      userId_subjectId_itemKey: { userId, subjectId: id, itemKey: key },
    },
    create: { userId, subjectId: id, itemKey: key, ...counts },
    update: {
      correctCount: { increment: counts.correctCount },
      incorrectCount: { increment: counts.incorrectCount },
      lastStudiedAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true });
}
