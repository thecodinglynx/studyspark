import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/lineage/progress/route";
import LineagePage from "@/app/lineage/page";
import { kenpoChart } from "@/lib/kenpo-chart";
import { prisma } from "@/lib/prisma";
import { signInAs } from "../helpers/auth";
import { createUser } from "../helpers/factories";
import { rawRequest, request } from "../helpers/http";
import { redirectTarget, renderPage } from "../helpers/render";

const answer = (body: unknown) => POST(request("POST", "/api/lineage/progress", body));
const key = `person:${kenpoChart.nodes.find((node) => node.kind === "person")!.id}`;

const studyStats = (userId: string) =>
  prisma.lineageProgress.findMany({
    where: { userId },
    select: { itemKey: true, correctCount: true, incorrectCount: true },
  });

describe("lineage progress", () => {
  it("is saved for signed-in users, for facts on the chart only", async () => {
    expect((await answer({ key, correct: true })).status).toBe(401);

    const user = await createUser();
    const other = await createUser();
    signInAs(user);
    expect((await answer({ key: "person:nobody", correct: true })).status).toBe(400);
    expect((await POST(rawRequest("POST", "/api/lineage/progress", "nope"))).status).toBe(400);

    await answer({ key, correct: true });
    await answer({ key, correct: false });
    await answer({ key, correct: false });
    signInAs(other);
    await answer({ key, correct: true });

    expect(await studyStats(user.id)).toEqual([{ itemKey: key, correctCount: 1, incorrectCount: 2 }]);
    expect(await studyStats(other.id)).toEqual([{ itemKey: key, correctCount: 1, incorrectCount: 0 }]);
  });

  it("shows the page to any signed-in user and nobody else", async () => {
    expect(await redirectTarget(() => LineagePage())).toBe("/login");

    signInAs(await createUser());
    expect(renderPage(await LineagePage()).text).toContain("Kenpo lineage");
  });
});
