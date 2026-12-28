import { and, desc, eq, isNotNull, isNull, or } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { member, userNotification } from "@/lib/db/schema";

export type NotificationRecord = typeof userNotification.$inferSelect;

export async function createNotification(input: {
  userId: string;
  organizationId?: string | null;
  type: string;
  message: string;
}): Promise<void> {
  const db = getDb();
  await db.insert(userNotification).values({
    id: crypto.randomUUID(),
    userId: input.userId,
    organizationId: input.organizationId ?? null,
    type: input.type,
    message: input.message,
  });
}

export async function getUnreadNotifications(
  userId: string,
): Promise<NotificationRecord[]> {
  const db = getDb();
  const rows = await db
    .select({ notification: userNotification })
    .from(userNotification)
    .leftJoin(
      member,
      and(
        eq(member.organizationId, userNotification.organizationId),
        eq(member.userId, userNotification.userId),
      ),
    )
    .where(
      and(
        eq(userNotification.userId, userId),
        isNull(userNotification.readAt),
        or(isNull(userNotification.organizationId), isNotNull(member.id)),
      ),
    )
    .orderBy(desc(userNotification.createdAt))
    .limit(20);

  return rows.map((row) => row.notification);
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<boolean> {
  const db = getDb();
  const updated = await db
    .update(userNotification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(userNotification.id, notificationId),
        eq(userNotification.userId, userId),
        isNull(userNotification.readAt),
      ),
    )
    .returning({ id: userNotification.id });

  return updated.length > 0;
}
