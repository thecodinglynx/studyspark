import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { lineageSchema } from "@/lib/lineage";

type Context = { params: Promise<{ id: string }> };

/** The owner and editors of a subject may add, replace or remove its chart. */
async function checkEditor(subjectId: string) {
  const session = await getCurrentSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const subject = await prisma.subject.findFirst({
    where: {
      id: subjectId,
      OR: [
        { ownerId: userId },
        { shares: { some: { userId, role: "EDITOR" } } },
      ],
    },
    select: { id: true },
  });

  return subject
    ? null
    : NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function PUT(request: Request, context: Context) {
  const { id } = await context.params;
  const refused = await checkEditor(id);
  if (refused) return refused;

  const parsed = lineageSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "This is not a valid lineage chart file" },
      { status: 400 }
    );
  }

  await prisma.lineageChart.upsert({
    where: { subjectId: id },
    create: { subjectId: id, data: parsed.data },
    update: { data: parsed.data },
  });

  revalidatePath(`/subjects/${id}`);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const refused = await checkEditor(id);
  if (refused) return refused;

  // Progress is kept, so it is still there if the chart is added again.
  await prisma.lineageChart.deleteMany({ where: { subjectId: id } });

  revalidatePath(`/subjects/${id}`);
  return NextResponse.json({ ok: true });
}
