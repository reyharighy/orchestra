import { and, eq } from "drizzle-orm";
import { cache } from "react";

import { getPrimaryOrgRole, type OrgRole } from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { member } from "@/lib/db/schema";

export const getOrgRole = cache(
  async (userId: string, organizationId: string): Promise<OrgRole | null> => {
    const db = getDb();
    const [row] = await db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.userId, userId),
          eq(member.organizationId, organizationId),
        ),
      )
      .limit(1);

    return getPrimaryOrgRole(row?.role);
  },
);
