/**
 * Who may use the lineage: members of one group, and admins. Safe to import
 * in the browser; the server checks with lib/lineage-access.server.ts.
 */
export const LINEAGE_GROUP = "blackbelt2027";

export function mayUseLineage(user: {
  role?: string | null;
  groupName?: string | null;
}): boolean {
  return (
    user.role === "ADMIN" ||
    user.groupName?.trim().toLowerCase() === LINEAGE_GROUP
  );
}
