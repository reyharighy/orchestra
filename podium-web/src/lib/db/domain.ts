import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { member, organization, team, user } from "./auth-schema";

export const accessScopeType = pgEnum("access_scope_type", [
  "workspace",
  "project",
]);

export const accessRole = pgEnum("access_role", ["editor", "viewer"]);

export const workspace = pgTable(
  "workspace",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("workspace_organizationId_slug_unique").on(
      table.organizationId,
      table.slug,
    ),
    uniqueIndex("workspace_organizationId_name_unique").on(
      table.organizationId,
      sql`lower(${table.name})`,
    ),
    index("workspace_organizationId_idx").on(table.organizationId),
  ],
);

export const project = pgTable(
  "project",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("project_workspaceId_slug_unique").on(
      table.workspaceId,
      table.slug,
    ),
    uniqueIndex("project_workspaceId_name_unique").on(
      table.workspaceId,
      sql`lower(${table.name})`,
    ),
    index("project_workspaceId_idx").on(table.workspaceId),
  ],
);

export const workspaceAdmin = pgTable(
  "workspace_admin",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("workspace_admin_workspaceId_userId_unique").on(
      table.workspaceId,
      table.userId,
    ),
    index("workspace_admin_organizationId_idx").on(table.organizationId),
    index("workspace_admin_workspaceId_idx").on(table.workspaceId),
    index("workspace_admin_userId_idx").on(table.userId),
    foreignKey({
      columns: [table.organizationId, table.userId],
      foreignColumns: [member.organizationId, member.userId],
      name: "workspace_admin_organization_member_fk",
    }).onDelete("cascade"),
  ],
);

export const accessGrant = pgTable(
  "access_grant",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    teamId: text("team_id")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    scopeType: accessScopeType("scope_type").notNull(),
    scopeId: text("scope_id").notNull(),
    role: accessRole("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("access_grant_team_scope_unique").on(
      table.teamId,
      table.scopeType,
      table.scopeId,
    ),
    index("access_grant_organizationId_idx").on(table.organizationId),
    index("access_grant_scope_idx").on(table.scopeType, table.scopeId),
    index("access_grant_teamId_idx").on(table.teamId),
  ],
);

export const ownershipTransfer = pgTable(
  "ownership_transfer",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").default("pending").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("ownership_transfer_pending_org_to_unique")
      .on(table.organizationId, table.toUserId)
      .where(sql`${table.status} = 'pending'`),
    index("ownership_transfer_organizationId_idx").on(table.organizationId),
    index("ownership_transfer_toUserId_idx").on(table.toUserId),
  ],
);

export const userNotification = pgTable(
  "user_notification",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    type: text("type").notNull(),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    index("user_notification_userId_idx").on(table.userId),
    index("user_notification_organizationId_idx").on(table.organizationId),
  ],
);
