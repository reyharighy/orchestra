import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

import { organization } from "./auth-schema";

export const accessSubjectType = pgEnum("access_subject_type", [
  "user",
  "team",
]);

export const accessScopeType = pgEnum("access_scope_type", [
  "workspace",
  "project",
]);

export const accessRole = pgEnum("access_role", ["admin", "editor", "viewer"]);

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
    index("project_workspaceId_idx").on(table.workspaceId),
  ],
);

export const accessGrant = pgTable(
  "access_grant",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    subjectType: accessSubjectType("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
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
    uniqueIndex("access_grant_subject_scope_unique").on(
      table.subjectType,
      table.subjectId,
      table.scopeType,
      table.scopeId,
    ),
    index("access_grant_organizationId_idx").on(table.organizationId),
    index("access_grant_scope_idx").on(table.scopeType, table.scopeId),
    index("access_grant_subject_idx").on(table.subjectType, table.subjectId),
  ],
);
