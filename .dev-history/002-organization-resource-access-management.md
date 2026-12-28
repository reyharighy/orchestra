# Resource, team, and access management

> **Snapshot (implemented).** This document records the implemented organization, resource, team, invitation, and access-management phase for Podium as of `2026-12-28`.

- **Branch:** `feat/organization-resource-access-management` (merged into `main`)
- **Date:** `2026-12-28`
- **Status:** implemented and verified

## Goal and scope

`001-initial-implementation.md` covers the auth, account, profile, password, social provider, email, cooldown, and initial tenancy foundation. This phase replaces the provisional personal-organization and team-membership model with the resource and access model used by Podium:

- Organization memberships with `owner`, `admin`, and `member` roles, organization creation/joining, and multi-organization membership.
- Workspace and project lifecycle management, including rename, hard delete, and cascade cleanup.
- Organization-scoped AI-agent teams as grant subjects, with team management UI and `editor`/`viewer` grants on workspaces and projects.
- Delegated workspace admins as the only human resource-admin role below the organization.
- Email invitations with explicit acceptance, resend cooldown, revocation, expiry, and cleanup.
- Ownership transfer with explicit acceptance, self-demotion, leave/kick rules, and in-app notifications.
- A production/development Compose cleanup worker for expired verification rows and expired pending invitations.

Out of scope and unchanged from the previous phase: human team membership, direct user access grants, project admins, personal-organization auto-provisioning, active-team context, audit/history storage, and migration files. Agent composition/orchestration, machine credentials, API keys, and later execution features remain deferred.

## Roles and capabilities

| Actor/role                 | Representation                                                           | Capabilities and scope                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization owner         | `organization_member.role = owner`; at least one owner, multiple allowed | Global admin for the organization: workspaces, projects, teams, grants, invitations, membership administration, and workspace-admin assignments. Owner-only: promote/demote organization admins, request/cancel ownership transfers, delete the organization. Cannot be demoted or kicked by another user; may self-demote to `member` while another owner remains.                                                 |
| Organization admin         | `organization_member.role = admin`                                       | Global admin for workspaces, projects, teams, grants, and membership/invitation administration. May assign/revoke workspace admins for organization members. Cannot manage organization admins/owners or delete the organization. May self-demote to `member`.                                                                                                                                                      |
| Workspace admin            | `workspace_admin` row (`organizationId`, `workspaceId`, `userId`)        | Admin for assigned workspace(s) and every project inside them: workspace settings/delete, project create/rename/delete, organization team registry management, and team grants (`editor`/`viewer`) targeting the workspace or its projects. Cannot manage other users' workspace-admin assignments, organization roles/invitations, other workspaces, or grants outside its scope. May remove their own assignment. |
| Organization member        | `organization_member.role = member`                                      | No workspace, project, or team-management access unless separately assigned workspace admin. May be assigned workspace admin, kick only when plain member, or self-demote/leave according to the membership rules.                                                                                                                                                                                                  |
| Workspace admin assignment | `workspace_admin` unique on `(workspaceId, userId)`                      | No simultaneous organization owner/admin role and workspace-admin assignment. Owner/admin may assign/revoke; only an owner may atomically move an organization admin to workspace admin. Multiple workspaces per user are allowed. Self-removal is allowed. Promotion to organization admin removes workspace-admin rows in that organization.                                                                      |
| Team grant `editor`        | `access_grant` with team subject and workspace/project scope             | AI-agent team execution access to the granted scope; workspace grants inherit into every project in that workspace. Does not authorize any human user.                                                                                                                                                                                                                                                              |
| Team grant `viewer`        | `access_grant` with team subject and workspace/project scope             | AI-agent team read-only execution access to the granted scope; workspace grants inherit into every project. Does not authorize any human user.                                                                                                                                                                                                                                                                      |
| Team entity                | `team` organization-scoped row, no human membership                      | Reusable organization-level grant subject for AI agents/agent groups; managed by organization owner/admin and workspace admins; may have zero grants.                                                                                                                                                                                                                                                               |

Human authorization derives only from the organization role plus `workspace_admin` rows. Team grants never make a user a member or grant dashboard access.

## Membership, role, and ownership rules

- Users enter an organization only through explicit invitation acceptance, always initially as `role = member`. Creating an organization manually makes the creator an `owner`.
- Membership is many-to-many between users and organizations through `organization_member`, unique on `(organizationId, userId)`. Personal organizations, automatic provisioning, and profile-name synchronization with organization names are removed.
- Organization role management by another user is owner-only:
  - Owner may promote a `member` to `admin`, demote an `admin` to `member`, and request ownership transfer to an existing member.
  - Organization admins cannot promote/demote peers or owners.
  - Owners cannot be demoted or removed by another user; an owner must self-demote to `member` while another owner remains.
  - Self-demotion is allowed for `owner` (only while another owner exists), `admin`, and `workspace_admin` (by removing their own assignment).
- Workspace-admin assignment rules:
  - Organization owner/admin may assign/revoke workspace admins for any workspace in the organization, but only for organization members. Owners cannot be workspace admins.
  - An owner may atomically move an organization `admin` to workspace admin: the target's organization role becomes `member` and the target gets the workspace-admin assignment; the target's other workspace-admin rows in the organization are cleared during the transaction.
  - Promotion of a workspace admin to organization `admin` atomically removes all of that user's workspace-admin rows in the organization; later demotion to `member` does not restore them.
  - Workspace admins cannot assign/revoke other users' workspace-admin assignments. Workspace-admin mutation requires the actor's organization role and assignment checks inside the transaction with an organization-level advisory lock.
- Ownership transfer:
  - An owner may request a transfer to another organization member who is not already an owner. Only one pending transfer per organization + target is allowed.
  - The target explicitly accepts or declines from the dashboard; the requesting owner may cancel while pending. Conditional updates reject transfers that are no longer pending.
  - Acceptance makes the target an `owner` (existing owners remain owners), removes the target's workspace-admin assignments in the organization, and clears the related notification.
  - All owners stay owners; the sole remaining owner cannot self-demote.
- Leave and kick:
  - A user may leave only when their organization role is `member` and they have no workspace-admin assignments in that organization.
  - Only organization owner/admin may kick, and only a plain `member`. Organization admins must be demoted to `member` first; owners cannot be kicked.
  - Removing membership cascades workspace-admin rows for that user/organization, clears matching `session.activeOrganizationId` values, and deletes that user's notifications for the organization.
- Organization deletion is owner-only with exact organization-name confirmation. It clears matching active-organization session pointers and cascades memberships, workspace admins, workspaces, projects, teams, grants, invitations, ownership transfers, and notifications.

## Teams and access grants

- Teams are plain organization-scoped entities with `id`, `name`, `organizationId`, and timestamps. Human team membership, team roles, human team invitations, team member counts, and `session.activeTeamId` are removed.
- Team name is normalized (trimmed, internal whitespace collapsed), limited to 80 characters, must contain at least one Unicode letter/number, and is unique case-insensitively per organization.
- Organization owner/admin and workspace admins may create, rename, and delete teams. Team management is organization-wide for workspace admins because teams are reusable organization-level subjects. Deleting a team deletes its grants and reports the number of removed grants; it does not delete workspaces or projects.
- Grants target teams only. Scope is `workspace` or `project`, role is `editor` or `viewer`; `admin` is not a grant role. Team and scope must belong to the same organization.
- A team has at most one grant per scope (`teamId`, `scopeType`, `scopeId`), saved with an upsert. Workspace grants apply to all projects in the workspace; project grants add access on that project. Effective agent access is the highest applicable role.
- A project-specific grant that would not raise the team's effective access above an existing workspace-wide grant is rejected in the domain layer and the UI disables the no-effect form state.
- Grant administration is limited to organization owner/admin or a workspace admin for the assigned workspace and its projects. Grants can be revoked by authorized actors; deleting a project/workspace/team removes affected grants. Because `scopeId` is polymorphic, workspace/project deletions explicitly remove grants for their scopes.
- Teams, grants, and workspace-admin changes are immediate dashboard administration actions with UI feedback and in-app notifications where a human user is affected; they do not send invitation emails or create invitation tokens.

## Invitations

- Invitation creation, listing, resend, and revocation are organization owner/admin only. Workspace admins cannot manage organization invitations.
- Invitations are organization-membership only and always create `role = member` on acceptance. There is no invitation target for workspace, project, or team; no `teamId` column is retained. Elevated roles and workspace-admin assignments happen after membership through dashboard actions.
- Creation validates and normalizes the email, rejects an email already belonging to an organization member with `already_member`, and does not require the invitee to already have an account. No email is sent for role/admin changes.
- Pending invitation rules:
  - Expiry is 24 hours from creation/resend.
  - At most one pending invitation per `(organizationId, email)` exists, enforced by a partial unique index and checked under an advisory transaction lock. An unexpired duplicate is rejected; an expired pending row is replaced.
  - Token generation is deferred until after duplicate checks; only the SHA-256 token hash is stored. Invitation links contain the raw token and resolve through `/invitations/[token]`.
  - Resend uses a 60-second per-invitation cooldown (`lastSentAt`). A successful resend rotates the token, resets expiry to 24 hours, and invalidates the previous link. A send failure restores the previous token, expiry, and `lastSentAt`; a creation send failure removes the new pending row.
  - Revoke sets status `revoked` only for pending, unexpired invitations. Resend/revoke for missing, expired, revoked, accepted, or already-terminal invitations returns `invalid_or_expired`.
  - Prefix/unrelated cooldowns are not reused: invitations use their own per-invitation cooldown, while authentication email flows keep their existing per-client cooldown markers.
- Preview/acceptance:
  - `/invitations/[token]` shows organization, inviter, invited email, and pending/expiry status; loading the page never consumes the invitation.
  - Missing, expired, revoked, and other non-accepted terminal invitations all show the same invalid-or-expired UI and recovery links. Accepted invitations show an accepted page only for the matching verified session; if the user is no longer a member, the page shows that the invitation is no longer active.
  - If the visitor is not signed in or unverified, they are routed to `/sign-in-or-create` with the invited email prefilled and a safe `next` path back to the invitation page. Sign-in, sign-up, social OAuth, and verification-email completion preserve that safe return path.
  - Acceptance requires a verified session whose normalized email matches the invitation, an existing organization, and a pending, unexpired invitation. The domain re-checks all state inside an advisory-locked transaction, creates the `member` row, marks the invitation `accepted`, and sets the accepting session's `activeOrganizationId`. An existing member gets `already_member` without inserting a duplicate membership.
  - Auth token flows treat expired and invalid/missing tokens identically: signup verification, profile set-password, and password-reset validation return the unified invalid outcome with the same invalid-or-expired messages and recovery links.
- Safe return paths accept only local paths starting with `/` (not `//`), reject backslashes and control characters, and reject `/api` paths.

## Dashboard, routes, and session context

- `session.activeOrganizationId` is per-session UI context, not a security boundary. Better Auth's organization plugin supplies session organization context and `setActiveOrganization`; application server actions always authorize against the target membership/role.
- Better Auth built-in organization mutation, member-role, invitation, creation/update/delete, and slug-check endpoints are blocked with 404 so callers cannot bypass application rules. The Better Auth human teams plugin is removed; the client uses `organizationClient()` for `setActive` in the organization switcher.
- `/dashboard` is filtered to the active organization:
  - Owner/admin see organization settings, members, invitations, ownership-transfer controls, all workspaces/projects, teams, grants, and workspace-admin assignments.
  - Workspace admins see their assigned workspaces, projects inside them, team registry controls, and grants for their scopes; they do not see organization settings, other workspaces/projects, or controls for assigning other workspace admins.
  - Plain members without workspace-admin assignments see the empty resource-access state and self-service leave; workspace admins can self-remove their assignment before leaving.
  - Users with zero organizations see a create-organization form and guidance to join through an invitation link.
- Organization creation inserts the organization with a random immutable 16-character hex slug and an owner membership in one transaction, and sets `activeOrganizationId` on the current session. Changing names never changes slugs.
- The organization switcher calls Better Auth `setActive` and refreshes the page; the select is disabled while pending. If `activeOrganizationId` is stale or missing, dashboard reads fall back to the user's first organization without mutating the session; switching organizations updates only the active session.
- Detail routes implemented:
  - `/dashboard/organizations/[organizationId]/settings`: organization details, incoming ownership transfers, members/roles, pending transfers, invitations, self-demotion, organization deletion confirmation.
  - `/dashboard/workspaces/[workspaceId]`: workspace details, workspace-admin management, workspace rename/delete, workspace-wide grants, project list/create/rename/delete, team registry.
  - `/dashboard/projects/[projectId]`: effective access, inherited workspace grants, project-specific grants, no-effect guard, grant creation/revocation.
  - Unauthorized or missing detail resources return the not-found UI without leaking resource data.
- Dashboard mutations are server actions in `src/app/dashboard/actions.ts` (29 actions), all requiring a verified session (`emailVerified`) and mapping domain/auth/entity errors to safe toast states. Client forms use the shared `ActionForm` (pending labels, confirmations, toast feedback, reset/refresh, cooldown countdown) and `ProjectGrantForm`; presentational UI never substitutes for server enforcement.
- Notifications are in-app `user_notification` rows for organization-role changes, workspace-admin assignment/removal, and ownership-transfer requests; the dashboard shows unread notifications, allows the owner to mark one read, and hides/removes notifications for organizations the user no longer belongs to. Ownership accept/decline/cancel removes the corresponding request notification.

## Data model and persistence

- `organization_member` (Drizzle export `member` for Better Auth schema mapping) has unique `(organizationId, userId)` and cascades on user/organization deletion. `session` keeps a nullable text `activeOrganizationId`; no active-team field or human team plugin fields exist.
- `team` is organization-scoped with unique lowercased `(organizationId, name)` and cascade deletion from the organization.
- `invitation` has organization, normalized email, role/status defaults (`member`/`pending`), nullable unique `tokenHash`, `expiresAt`, `lastSentAt`, timestamps, and inviter user FK with organization deletion cascade. A partial unique index enforces one pending invitation per organization + email.
- `workspace` and `project` have random immutable 16-hex slugs, unique slug per parent, and case-insensitive unique names per parent (`lower(name)`). Both cascade from their parent resource.
- `workspace_admin` has organization/workspace/user FKs, unique `(workspaceId, userId)`, cascade from organization, workspace, and a composite FK to `organization_member(organizationId, userId)`, plus indexes for lookups. No project-admin table exists.
- `access_grant` has organization FK cascade, team FK cascade, polymorphic `scopeType`/`scopeId`, role enum (`editor`/`viewer`), unique `(teamId, scopeType, scopeId)`, and timestamps. Scope references are validated in the domain; scope deletions clean grants explicitly.
- `ownership_transfer` has organization/from-user/to-user FKs, status (`pending` by default), timestamps, a partial unique index for pending `(organizationId, toUserId)`, and cascade on organization/user deletion.
- `user_notification` has user FK cascade, nullable organization FK cascade, type/message, `createdAt`, and nullable `readAt`; reads filter to unread rows for the user and exclude notifications whose organization membership no longer exists.
- `verification` continues to store Better Auth tokens and Podium email/cooldown markers; cleanup deletes any expired verification row by `expiresAt` regardless of identifier type.
- Transactions and locking protect concurrent mutations: organization-role advisory locks for role/ownership/membership changes, per-email/per-invitation/per-token advisory locks for invitation creation/resend/acceptance, conditional updates for pending ownership transfers and invitation states, and unique indexes for names, memberships, workspace admins, grants, and pending invitations/transfers. `getOrgRole` is request-memoized via React `cache` for repeated checks during a server render.
- Entity names are normalized to 80 characters maximum with at least one Unicode letter/number; slugs are generated from `crypto.randomUUID()` (16 hex chars), not from names. No legacy personal-organization naming file remains.

## Cleanup worker and runtime configuration

- The Compose stack includes a dedicated `cleanup-worker` service in both production (`docker-compose.yml`, reusing the Podium image) and development (`docker-compose.dev.yml`, Node image with mounted project). The production image copies `scripts` into the runner stage; the worker has no published port.
- `scripts/cleanup-worker.mjs` runs every 60 seconds by default. Test-only overrides are CLI `--once`, `--before <ISO timestamp>`, and `CLEANUP_INTERVAL_MS`; Compose does not set the interval override. Invalid interval values fail before opening the database pool.
- Each run deletes expired `verification` rows (all identifier types: signup, set-password, reset-password, email cooldown, auth state) and expired `invitation` rows only when `status = 'pending'`. Terminal invitation statuses (`revoked`, `accepted`, `rejected`, `canceled`) are preserved; repeated runs are idempotent.
- The default cutoff uses PostgreSQL UTC time `(NOW() AT TIME ZONE 'UTC')`; `--before` converts the provided timestamp to a UTC timestamp parameter. The worker logs counts, catches loop errors, ignores overlapping ticks, and shuts down cleanly on `SIGTERM`/`SIGINT`.
- `src/lib/cleanup.ts` provides the equivalent Drizzle helper `runExpiredCleanup` for library/integration-test coverage.
- Local host ports are Podium `127.0.0.1:3100 -> 3000` and Mailpit `127.0.0.1:8026 -> 8025` (PostgreSQL `127.0.0.1:5433 -> 5432`), with matching `.env.example` defaults, Compose defaults, and `BETTER_AUTH_URL` fallback `http://localhost:3100` when no environment override is provided.
- Invitation emails reuse the existing email provider/service abstraction and template escaping. Invitation subject is `Join <organization> on Podium`, body includes organization/inviter names and 24-hour expiry, and the action link opens `/invitations/<token>`. Verification email links append a sanitized `next` query parameter when present.
- Auth email flows no longer distinguish expired from invalid tokens in status codes/messages or UI headings; reset-password and profile-set-password pages show the unified invalid-or-expired state, and `/verify-email` does the same while retaining the already-registered branch.

## Key source map

- Data/auth: `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/auth/{authorization,membership,invitations,dashboard,detail-views,notifications,org-role,permissions,errors,credentials,email-verification,password-reset-tokens,profile,tokens}.ts`, `src/lib/db/{auth-schema,domain,errors,index,schema}.ts`, `src/lib/{entities,safe-redirect,cleanup}.ts`, `src/lib/email/{service,templates}.ts`.
- UI/routes: `src/app/dashboard/{actions.ts,action-form.tsx,dashboard-view.tsx,detail-views.tsx,organization-switcher.tsx,project-grant-form.tsx,create-entity-form.tsx}`, `src/app/dashboard/organizations/[organizationId]/settings/page.tsx`, `src/app/dashboard/workspaces/[workspaceId]/page.tsx`, `src/app/dashboard/projects/[projectId]/page.tsx`, `src/app/invitations/[token]/{page.tsx,invitation-content.tsx}`, `src/app/sign-in-or-create/*`, `src/app/verify-email/*`, `src/app/reset-password/page.tsx`, `src/app/profile/set-password/page.tsx`, `src/app/page.tsx`.
- Runtime: `Dockerfile`, `docker-compose.yml`, `docker-compose.dev.yml`, `.env.example`, `scripts/cleanup-worker.mjs`.
- Tests: `tests/{resource-access.integration.test.ts,invitations.integration.test.ts,cleanup-worker.test.ts,server-actions.integration.test.ts,resource-ui.test.tsx,auth-domain.test.ts,auth-email-flows.test.tsx,auth-page.test.tsx,email-auth.integration.test.ts,profile.test.tsx}` plus existing auth/UI tests.

## Verification

- `pnpm format` and `pnpm check` (`eslint`, `next typegen && tsc --noEmit`, Prettier check) pass.
- `pnpm test` with `DATABASE_URL` loaded from `.env.development`: **13 test files, 233 tests pass**. DB integration tests skip automatically without `DATABASE_URL`.
- `pnpm build` passes with the final route table (`/`, `/_not-found`, `/api/auth/[...all]`, `/dashboard`, `/dashboard/organizations/[organizationId]/settings`, `/dashboard/projects/[projectId]`, `/dashboard/workspaces/[workspaceId]`, `/forgot-password`, `/invitations/[token]`, `/profile`, `/profile/set-password`, `/reset-password`, `/sign-in-or-create`, `/verify-email`).
- Coverage includes: organization creation/empty state, schema constraints, membership/role/ownership transfer/leave/kick invariants, workspace/project lifecycle and cascades, team CRUD and grant authority, scoped effective access and no-effect project grants, invitation lifecycle/resend rotation/cooldown/revocation/expiry/acceptance/cleanup, blocked Better Auth organization endpoints, expired-vs-invalid auth parity, all 29 server-action session guards and authorization scenarios, cleanup-worker Compose config/clock/idempotency/interval/shutdown behavior, and UI management flows.
- Browser end-to-end verification against the dev stack passed 16 scenario groups covering organization and invitation flows, multi-organization switching/stale session fallback, workspace/project/team CRUD and cascade deletion, grants, role promotion/demotion, workspace-admin boundaries, ownership transfers, leave/kick cleanup, and organization deletion. Test-created data and emails were cleaned up and pre-existing developer data was verified unchanged.
- Commit-snapshot verification: the feature commit passed checks, tests, and build independently; the worker-service commit passed checks and tests; the final commit tree matches the fully verified implementation tree.

## Constraints and deferred work

- Authorization remains server-side; UI controls are presentational. `activeOrganizationId` never authorizes access by itself.
- No migration files are maintained in the current workflow; schema changes use `drizzle-kit push` in development. No audit/history retention exists in this phase; revoke/delete is final.
- Team grants define future AI-agent execution access only; agent composition/orchestration and credentials are deferred. There is no human team membership, team switcher, project admin, direct user grant, or team-targeted invitation.
- Email/token infrastructure remains generic and environment-configurable; no secrets, private URLs, or environment-specific access infrastructure are stored in the repository.
- DB integration tests stay under `podium-web/tests/` and skip when `DATABASE_URL` is absent.
