# Swiss editorial UI/UX baseline

> **Working document.** This guide records Podium's Swiss editorial UI/UX baseline as it is implemented and refined.
>
> **Continues:** [`002-organization-resource-access-management.md`](./002-organization-resource-access-management.md). Dokumen 003 hanya mengubah lapisan UI/UX di atas kontrak fungsional 002; tidak mengubah aturan akses, skema data, atau kontrak server action.

- **Branch:** `feat/swiss-editorial-ui` (from updated `main` after 002)
- **Date:** `2026-12-28`
- **Status:** implemented baseline; iterative refinement in progress

## Goal and scope

Replace Podium's mixed card-and-slate interface with one Swiss editorial baseline across the whole app:

- Shared visual language: small tracked uppercase eyebrow, one large figure, a quiet title or description, hairlines, and flat bordered rows instead of nested cards and shadows.
- Neutral paper/ink tokens with Podium's existing dark accent (deep slate in light mode, lifted slate in dark mode). Gold is not adopted.
- Light and dark themes with dark as the default, persisted per browser, with a header/sidebar toggle and the `d` hotkey outside typing targets.
- Authenticated shell: persistent left sidebar with organization switcher, role-aware navigation, in-app notifications dropdown, account link, theme toggle, and sign out; mobile drawer.
- Management UX: catalog frames, row action menus, dialogs for create/rename/delete/confirm actions, and server-action feedback preserved.
- Dedicated catalog pages for workspaces and teams, plus workspace detail, project detail, organization settings, and profile.
- Landing and authentication remain separate pages. Authentication pages share one editorial page frame instead of a combined slide view.
- Concise English copy. Long explanations move to short descriptions or contextual help.

Out of scope: authentication and authorization semantics, database schema, server-action contracts, route paths, OAuth providers, invitation lifecycle, and deferred AI-agent execution features. Existing server actions remain the mutation boundary; UI interaction changes must not bypass them.

## Context carried from 002

Dokumen 002 adalah baseline fungsional yang dipakai UI ini. Hal-hal berikut dari 002 harus dipertahankan:

- **Peran dan akses:** organization `owner`/`admin`/`member`, `workspace_admin` per workspace, dan team grant `editor`/`viewer` untuk workspace/project. Team grant adalah akses eksekusi AI-agent, bukan keanggotaan atau akses manusia. Rules lengkap ada di 002 bagian _Roles and capabilities_ dan _Membership, role, and ownership rules_.
- **Batas otorisasi:** otorisasi tetap di server action/domain, bukan di komponen UI. `session.activeOrganizationId` hanya konteks tampilan; server action wajib mengecek membership/role target.
- **Mutation boundary:** 29 server action di `src/app/dashboard/actions.ts` tetap menjadi satu-satunya jalur mutasi. Perubahan UI (dialog, row action menu, toast, pending state) tidak boleh menambah jalur mutasi baru atau melewati action tersebut.
- **Route dan surface 002:** `/dashboard`, `/dashboard/workspaces/[workspaceId]`, `/dashboard/projects/[projectId]`, `/dashboard/organizations/[organizationId]/settings`, `/profile`, `/invitations/[token]`, serta alur auth (`/sign-in-or-create`, `/verify-email`, `/reset-password`, `/profile/set-password`) dan landing `/`. Path dan perilaku unauthorized/missing (not-found tanpa bocor data) dipertahankan.
- **Perilaku domain yang tampil di UI:**
  - Organisasi tanpa organisasi menampilkan form create-organization; undangan masuk lewat `/invitations/[token]`.
  - Switcher organisasi memanggil `setActive`; fallback ke organisasi pertama bila session context stale/tidak ada, tanpa memutasi session.
  - Project grant dengan efek no-op tetap ditolak domain dan form-nya disabled.
  - Notifikasi in-app adalah `user_notification`; item unread bisa di-dismiss lewat action yang sudah ada.
  - Teams adalah entitas organization-level tanpa human membership; halaman teams hanya untuk aktor yang boleh mengelola teams.
  - Detail resource yang unauthorized/missing memakai not-found UI tanpa membocorkan data.
- **Data/runtime 002:** tidak ada perubahan schema atau aturan otorisasi di 003. Cleanup worker, email/invitation cooldown, dan kontrak response error tetap seperti 002.

Referensi silang: 002 bagian _Key source map_, _Dashboard, routes, and session context_, _Data model and persistence_, dan _Verification_.

## Visual baseline

- **Type:** Geist sans for UI, Geist Mono for slugs and identifiers. Eyebrow is 10px, uppercase, medium weight, 0.16em tracking, muted. Titles use `text-2xl font-medium tracking-tight`; the catalog figure uses `text-5xl leading-none font-medium tracking-tight tabular-nums`.
- **Palette:** neutral oklch paper and ink tokens (`background`, `foreground`, `card`, `popover`, `secondary`, `muted`, `accent`, `border`, `input`, `destructive`) with Podium's deep slate accent for primary controls, active navigation rules, progress marks, and focus ring. Dark theme lifts the accent for contrast on near-black surfaces.
- **Geometry:** `--radius: 0rem`; flat hairline surfaces, no decorative shadows except transient toasts/dialogs. Selected controls use the accent rule; hover uses a muted background shift.
- **Theme:** `next-themes` class strategy, default dark, light toggle, no system theme, no transition flash.
- **Motion:** 160ms ease `[0.4, 0, 0.2, 1]` for entering rows/panels/toasts, Radix dialog scale motion, reduced-motion short-circuit. Route-level spinners are not gold/decorative.
- **Loading:** `workspace-skeleton` hairlines or an in-frame indeterminate mark; catalog figure shows a skeleton hairline until ready. Toasts remain transient and dismissible.

## Shell and navigation

- `AppShell` client shell with 280px desktop sidebar and animated mobile drawer.
- Sidebar order: Podium mark/wordmark, active organization switcher, role-aware navigation (Workspaces, Teams when allowed, Organization settings when allowed), notifications bell, then account block with profile link, active organization role, theme toggle, and sign out.
- Notifications move out of the dashboard page into the shell's notifications dropdown; each unread item can be dismissed through the existing server action.
- Organization switcher continues to call Better Auth `setActive` and refresh; stale or missing active session values fall back to the first organization without mutating the session.
- Not-found state lives inside the authenticated shell with a link back to workspaces.

## Pages and interaction patterns

- **Landing (`/`):** separate editorial page with header, hero copy, primary account action, ruled organization/workspace/project layers, and a dark branded field. No combined slide into sign-in.
- **Authentication pages:** `/sign-in-or-create`, `/forgot-password`, `/reset-password`, `/verify-email`, `/profile/set-password`, and `/invitations/[token]` share an editorial page frame with brand header, theme toggle, back link where appropriate, and hairline-separated content. All existing providers, tabs, cooldowns, and return paths stay intact.
- **Dashboard (`/dashboard`):** workspaces catalog with count figure, concise description, single primary create action opening a dialog, row links and row action menus, empty state, and plain-member self-service membership state.
- **Teams (`/dashboard/teams`):** organization-scoped teams catalog for users who can manage teams, with create dialog and row rename/delete dialogs.
- **Workspace detail (`/dashboard/workspaces/[workspaceId]`):** header with back link, slug/role meta, and actions menu; hairline sections for workspace admins, workspace-wide grants, and projects. Assignment/grant/creation forms open in dialogs; removals and destructive actions use confirmation dialogs.
- **Project detail (`/dashboard/projects/[projectId]`):** header with back link and actions menu; hairline sections for effective access, inherited workspace grants, and project-specific grants. Project grant form keeps the no-effect guard and opens in a dialog.
- **Organization settings (`/dashboard/organizations/[organizationId]/settings`):** header with role badge; sections for organization details, members and ownership transfers, invitations, self membership, and owner-only organization deletion. Member role/transfer/removal operations use row menus; invitations use a dialog plus resend cooldown and revoke confirmation.
- **Profile (`/profile`):** shared shell; editorial account header; sections for profile details, linked accounts, and password.
- **Empty/loading/error surfaces:** all skeletons and editorials use tokens; unauthorized/missing detail resources keep the not-found response without leaking data.

## Technical decisions

- Add UI dependencies for accessible primitives and theming: `next-themes`, `clsx`, `tailwind-merge`, `class-variance-authority`, `motion`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-dropdown-menu`, and `@radix-ui/react-slot`.
- Keep Next.js Cache Components patterns (`await io()` plus Suspense) and server actions. The dashboard layout loads the shell once (session, organizations, active role, permissions, and unread notifications); `getDashboardData` no longer loads notifications because the shell owns that data.
- Share action submission behavior through one client runner (`useActionRunner`: toast, router refresh/redirect, pending state) used by inline forms, dialogs, row menus, and cooldown buttons. Dialog actions can navigate to a destination after success (for example, deleting a workspace returns to the workspaces catalog).
- Dashboard mutation actions return result state only; the client runner refreshes the route after displaying feedback. Server actions no longer call `revalidatePath`, because an immediate layout RSC refresh masks success feedback by unmounting the row/dialog that triggered it. Profile actions keep their route-scoped revalidation.
- Disabled the framework development indicator overlay so it does not cover the sidebar account block in development.
- Shared date formatting uses UTC (`formatDateTimeUtc` / `formatDateUtc`) for invitation expiry, notifications, transfers, and team metadata.
- No new database tables or authorization rules.

## Implementation status

- [x] Design tokens, theme provider, theme hotkey, and shared UI primitives
- [x] Application shell, organization switcher, notifications dropdown, and dashboard layout
- [x] Dashboard catalog, teams page, workspace detail, project detail, organization settings
- [x] Profile, landing, authentication pages, invitations, not-found, loading states
- [x] Test updates and new UI coverage (`ui-system.test.tsx`, detail/dashboard test updates, teams loader integration coverage)
- [x] Formatting, lint, typecheck, tests, build, and browser verification

## Key implementation notes

- Tokens live in `src/app/globals.css`; accent uses Podium's dark slate (`--primary`, `--mark`, `--mark-field`) with a lifted slate variant in dark mode.
- Primitives live under `src/components/ui/` (`button`, `alert-dialog`, `dropdown-menu`, `catalog-frame`, `page-header`, `section`, `capsule-badge`, `mode-toggle`, `toast-provider`, `type`).
- Shell and auth frame: `src/components/app-shell.tsx`, `app-shell-frame.tsx`, `auth-shell.tsx`, `app-logo.tsx`, `brand-field.tsx`, `role-badge.tsx`, `src/lib/auth/shell.ts`, `src/app/dashboard/layout.tsx`.
- Dashboard actions: `src/app/dashboard/action-form.tsx` (runner and inline form), `action-dialog.tsx`, `row-action-menu.tsx`, `notification-menu.tsx`, `project-grant-form.tsx`.
- Views: `dashboard-view.tsx`, `teams-view.tsx`, `teams/page.tsx`, `workspace-detail-view.tsx`, `project-detail-view.tsx`, `organization-settings-view.tsx`, `detail-views.tsx`, `dashboard/not-found.tsx`, root `not-found.tsx`.
- Teams loader: `src/lib/auth/teams.ts` (`getTeamsPageData`); shared UTC date helpers: `src/lib/format-date.ts`.

## Verification

- `pnpm format`, `pnpm check` (`eslint`, `next typegen && tsc --noEmit`, Prettier check) pass.
- `pnpm test` with `DATABASE_URL` loaded from `.env.development`: **14 test files, 249 tests pass**. Coverage includes the new ActionDialog, RowActionMenu, AppShell, notification dropdown, TeamsView, project grant dialog, workspace self-removal dialog, and `getTeamsPageData` loader behavior alongside all existing domain/integration/server-action suites.
- `pnpm build` passes with the full route table including `/dashboard/teams`.
- Browser verification against the running development stack passed 10 scenario groups with no page or console errors: landing dark/light and theme toggle, separate auth route, shell/organization context/notifications dropdown dismiss, workspace create/rename via dialogs and row menu, workspace detail, teams create/rename, workspace-wide and project-specific grants with effective access, organization settings and invite dialog, profile, not-found inside shell, invalid invitation page, light dashboard, and mobile drawer. Verification created only isolated temporary user/organization/session/notification records and removed all of them afterward; pre-existing data was untouched. Screenshots are kept outside the repository for review.

## Deferred and iteration notes

- Future iterations can refine wording, density, and screen-specific interactions once the baseline is in use.
- No audit/history storage, personal organizations, project admins, human team membership, or direct user grants are introduced here.
