import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { kenpoChart } from "@/lib/kenpo-chart";
import { itemKeys } from "@/lib/lineage";
import { userMayUseLineage } from "@/lib/lineage-access.server";

const keys = itemKeys(kenpoChart);

const bodySchema = z.object({
  key: z.string().refine((key) => keys.has(key)),
  correct: z.boolean(),
});

/** Records one answer for the signed-in user. */
export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;
  if (!(await userMayUseLineage(userId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const { key, correct } = parsed.data;
  const counts = {
    correctCount: correct ? 1 : 0,
    incorrectCount: correct ? 0 : 1,
  };
  await prisma.lineageProgress.upsert({
    where: { userId_itemKey: { userId, itemKey: key } },
    create: { userId, itemKey: key, ...counts },
    update: {
      correctCount: { increment: counts.correctCount },
      incorrectCount: { increment: counts.incorrectCount },
      lastStudiedAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true });
}
