import { prisma } from "@/lib/prisma";
import { mayUseLineage } from "@/lib/lineage-access";

/**
 * Read from the database rather than the login token, so that moving someone
 * out of the group takes effect immediately.
 */
export async function userMayUseLineage(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, group: { select: { name: true } } },
  });
  return (
    user !== null &&
    mayUseLineage({ role: user.role, groupName: user.group?.name })
  );
}
