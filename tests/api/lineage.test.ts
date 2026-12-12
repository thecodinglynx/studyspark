import { describe, expect, it } from "vitest";
import { DELETE, PUT } from "@/app/api/subjects/[id]/lineage/route";
import { POST } from "@/app/api/subjects/[id]/lineage/progress/route";
import { DELETE as deleteSubject } from "@/app/api/subjects/[id]/route";
import LineagePage from "@/app/subjects/[id]/lineage/page";
import { prisma } from "@/lib/prisma";
import { signInAs } from "../helpers/auth";
import { createFlashcardSubject, createUser, shareSubject } from "../helpers/factories";
import { rawRequest, request, routeContext } from "../helpers/http";
import { testChart } from "../helpers/lineage";
import { redirectTarget, renderPage } from "../helpers/render";

async function setup() {
  const owner = await createUser();
  const viewer = await createUser();
  const editor = await createUser();
  const stranger = await createUser();
  const { subject } = await createFlashcardSubject(owner.id);
  await shareSubject(subject.id, viewer.id, "VIEWER");
  await shareSubject(subject.id, editor.id, "EDITOR");
  const context = routeContext({ id: subject.id });
  return { owner, viewer, editor, stranger, subject, context };
}

const put = (context: ReturnType<typeof routeContext<{ id: string }>>, body: unknown) =>
  PUT(request("PUT", "/lineage", body), context);

const answer = (context: ReturnType<typeof routeContext<{ id: string }>>, body: unknown) =>
  POST(request("POST", "/progress", body), context);

describe("lineage chart", () => {
  it("can be added by the owner and editors only", async () => {
    const { owner, viewer, editor, stranger, context } = await setup();

    expect((await put(context, testChart())).status).toBe(401);
    for (const user of [viewer, stranger]) {
      signInAs(user);
      expect((await put(context, testChart())).status).toBe(403);
    }
    for (const user of [owner, editor]) {
      signInAs(user);
      expect((await put(context, testChart())).status).toBe(200);
    }
    expect(await prisma.lineageChart.count()).toBe(1);
  });

  it("rejects a file that is not a chart", async () => {
    const { owner, context } = await setup();
    signInAs(owner);

    expect((await put(context, { nodes: [] })).status).toBe(400);
    expect((await PUT(rawRequest("PUT", "/lineage", "nope"), context)).status).toBe(400);
  });

  it("records each person's progress separately, for known facts only", async () => {
    const { owner, viewer, stranger, subject, context } = await setup();
    signInAs(owner);
    await put(context, testChart());

    signInAs(stranger);
    expect((await answer(context, { key: "person:ana", correct: true })).status).toBe(403);

    signInAs(viewer);
    expect((await answer(context, { key: "person:nobody", correct: true })).status).toBe(400);
    await answer(context, { key: "person:ana", correct: true });
    await answer(context, { key: "person:ana", correct: false });
    await answer(context, { key: "person:ana", correct: false });

    expect(await prisma.lineageProgress.findMany()).toEqual([
      expect.objectContaining({
        userId: viewer.id,
        subjectId: subject.id,
        itemKey: "person:ana",
        correctCount: 1,
        incorrectCount: 2,
      }),
    ]);
  });

  it("is shown to people with access and to nobody else", async () => {
    const { owner, viewer, stranger, subject, context } = await setup();
    signInAs(owner);
    await put(context, testChart());

    signInAs(viewer);
    const page = renderPage(await LineagePage({ params: context.params }));
    expect(page.text).toContain(`Back to ${subject.title}`);

    signInAs(stranger);
    expect(await redirectTarget(() => LineagePage({ params: context.params }))).toBe("/dashboard");
  });

  it("has no page until a chart is added", async () => {
    const { owner, context } = await setup();
    signInAs(owner);

    await expect(LineagePage({ params: context.params })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("keeps progress when the chart is removed and drops both with the subject", async () => {
    const { owner, context } = await setup();
    signInAs(owner);
    await put(context, testChart());
    await answer(context, { key: "person:ana", correct: true });

    expect((await DELETE(request("DELETE", "/lineage"), context)).status).toBe(200);
    expect(await prisma.lineageChart.count()).toBe(0);
    expect(await prisma.lineageProgress.count()).toBe(1);

    await put(context, testChart());
    await deleteSubject(request("DELETE", "/subject"), context);
    expect(await prisma.lineageChart.count()).toBe(0);
    expect(await prisma.lineageProgress.count()).toBe(0);
  });
});
