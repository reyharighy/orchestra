# Podium initial implementation

> **Living guide. Do not treat this file as a frozen snapshot.** This guide records the current implementation on branch `feat/auth-foundation` as of `2026-12-26`.

- **Branch:** `feat/auth-foundation`
- **Date:** `2026-12-26`
- **Status:** implemented and verified

## Goal and scope

`podium-web` is the Next.js control-plane UI for Orchestra. This branch implements the authentication, account, profile, tenancy, and authorization foundation, including the public auth flows and dashboard hierarchy.

In scope:

- Unified public auth page at `/sign-in-or-create`, Google/GitHub/Discord OAuth through a provider abstraction, email-only account creation with email verification, email/password sign-in, password reset, and profile management.
- Password strength rules, live requirement tracking, password visibility controls, and submit-button validation states.
- Personal organization auto-provisioning, profile display-name/organization-name sync, workspace and project creation, team-aware access grants, and server-side authorization.
- Unified toast feedback, client-level email-send cooldown, and a single-valid-reset-link policy.
- Docker Compose development overlay with PostgreSQL, Mailpit, Drizzle schema push, and a self-contained `podium-web` package inside the Orchestra monorepo.

Out of scope:

- Team management UI, invitation UI, and grant administration UI.
- Enterprise SSO (SAML/OIDC), SCIM, 2FA, passkeys, magic links, and account unlinking.
- Machine authentication (API keys, service accounts, runner tokens, webhook signing).
- Migration files and a production deployment workflow.
- Environment-specific access infrastructure; private development access remains an external infrastructure concern.

## Tenancy and authorization

Hierarchy: `Organization → Workspace → Project → Resource`. A `Team` is an access-grant subject, not a resource container.

| Term         | Scope                                                    | Responsibility                                                                                                  |
| ------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Organization | Top-level tenant                                         | Hard isolation boundary; owns members, teams, invitations, org roles, and future billing/audit/policy settings. |
| Workspace    | Inside an organization                                   | Collaboration boundary grouping projects; carries workspace grants and roles.                                   |
| Project      | Inside a workspace                                       | Owns concrete resources such as pipelines, runs, models, datasets, deployments, secrets, and artifacts.         |
| Team         | Organization-level, orthogonal to the resource hierarchy | Group of members that can receive workspace or project roles; owns no resources and contains no projects.       |

Decisions:

- Every user gets one personal organization on first `/dashboard` visit. Its name is `<display name>'s Organization` (falling back to email when the name is blank), updates when the profile name changes, and keeps its slug stable. Workspaces and projects are created manually.
- Organization roles are `owner`, `admin`, and `member`; workspace/project roles are `admin`, `editor`, and `viewer`. Organization `owner`/`admin` have implicit admin access below the organization; effective access is the union of direct user grants and team grants inherited downward (workspace grants reach projects, never upward), with the highest role winning.
- Authorization is enforced server-side with Drizzle-backed helpers in `src/lib/auth/authorization.ts` and pure permission logic in `src/lib/auth/permissions.ts`. Session checks happen in server components/actions; UI controls are presentational.

## Stack and data model

- Next.js 16 App Router (Cache Components, server components behind `<Suspense>`, server actions), React 19, TypeScript, Tailwind CSS 4, `lucide-react` 1.31.0 for UI icons, Vitest and Testing Library.
- Better Auth 1.7.32 with Drizzle adapter, organization plugin with teams enabled, and `nextCookies()`. Browser/auth origin comes from `BETTER_AUTH_URL`; allowed dev origins from `ALLOWED_DEV_ORIGINS`. Auth and DB initialize lazily so `next build` works without runtime env vars.
- Social providers are defined through a `SocialProvider` abstraction and catalog in `src/lib/auth/providers/`. Google, GitHub, and Discord enable only when both their client ID and client secret env vars are present. Google and GitHub request `prompt: "select_account"`; Discord requests `prompt: "consent"`. OAuth callbacks use `<BETTER_AUTH_URL>/api/auth/callback/<provider>`. Configured provider keys also become Better Auth `trustedProviders`.
- PostgreSQL 17, Drizzle ORM, `pg`; no migration files. The dev overlay runs `pnpm db:push` (`drizzle-kit push --force`) on startup.
- Tables:
  - Better Auth core: `user`, `session`, `account`, `verification`.
  - Organization plugin: `organization`, `member`, `invitation`, `team`, `team_member`, plus active organization/team fields on session.
  - Podium domain: `workspace` (organization FK, unique slug per organization), `project` (workspace FK, unique slug per workspace), `access_grant` (organization, subject type `user`/`team`, subject id, scope type `workspace`/`project`, scope id, role).
- `verification` also stores Podium's hashed pending sign-up tokens (`email-signup:<email>`), profile set-password tokens (`set-password:<userId>`), shared public email-send cooldown markers (`email-send-client-cooldown:<sha256(clientKey)>`), and Better Auth reset tokens (`reset-password:<token>`).
- Development stack: base `docker-compose.yml` plus `docker-compose.dev.yml` overlay; Postgres on `127.0.0.1:5433`, app on `127.0.0.1:3000`, Mailpit on `127.0.0.1:8025`; SMTP configured via generic `SMTP_*`/`EMAIL_FROM` env vars. No secrets are committed and `.env.development` is ignored.

## Authentication and account flows

### Unified auth page

- `/sign-in-or-create` is the only auth page URL. Old `/sign-in` and `/sign-up` routes do not exist (404, no redirects).
- The page heading **Sign in or create account** renders in the initial shell outside `<Suspense>`. The dynamic intro, provider buttons, reset-password feedback, and auth forms render inside the suspense boundary after connection/session/provider config resolves; a skeleton fills the panel while loading.
- Configured OAuth providers render as “Continue with <Provider>” buttons with their catalog icons; unconfigured providers are hidden. A divider appears only when at least one provider is configured. In development only, a setup notice appears when no provider is configured and lists the catalog providers whose env credentials are needed; production hides it.
- Below OAuth is a **Sign in / Create account** tab bar, one shared email input, and sliding content below the email input. Only content below the email moves between tabs; the email value persists across tab switches. Tab switching is client state only and never changes the URL or adds query parameters.
- Panels are stacked in one grid cell, active panel at `translate-x-0 opacity-100`, inactive panel offset by `calc(100% + 1.5rem)` with `opacity-0`, `aria-hidden`, and `inert`; transition targets `translate` and `opacity` (300ms, disabled under `prefers-reduced-motion`). This prevents adjacent-panel bleed while preserving slide motion.
- Public pages share a stable `min-h-[76px]` header and `scrollbar-gutter: stable` so the brand/header does not shift when navigating between landing and auth pages.

### OAuth

- Better Auth Google, GitHub, and Discord OAuth with automatic account creation on first sign-in. Accounts with the same verified email resolve to one user; `allowDifferentEmails: false` enforces same-verified-email matching for `linkSocial`.
- Provider metadata (id, label, description, env vars) lives in the catalog; formatted provider lists are derived from the catalog so UI copy and sign-in buttons stay in sync. Known provider icons render through `ProviderIcon`; unknown provider ids render an initials badge.
- `/profile` Linked accounts lists all catalog providers plus unknown linked provider ids (read-only, described as “Linked account”). Status badges read **Linked** / **Not linked**. Unconnected configured providers get a Link button using `linkSocial` with `callbackURL: "/profile?linked=<provider>"` and `errorCallbackURL: "/profile"`; unconfigured providers have no Link button. The section footnote lists only configured providers and is hidden when none are configured. No unlink action exists.
- Link return results/toasts are handled by a client feedback component that clears `linked`/`error` query params; mismatch errors such as `email_does_not_match` or `account_already_linked_to_different_user` are toasted.

### Password rules and input UX

- Every password field uses the shared `PasswordInput` component with an `Eye`/`EyeOff` toggle button that switches between masked and plain text. The toggle is a non-submit button with `aria-label`, `aria-pressed`, `aria-controls`, and disabled-state handling; each field toggles independently.
- Password rules are: **8–128 characters**, at least one **uppercase letter**, at least one **number**, and at least one **symbol**. Uppercase, digit, and symbol checks are Unicode-aware; spaces do not count as symbols.
- `credentials.ts` exposes the single validation source (`getPasswordError`, `getPasswordRequirementStatus`, `getPasswordRequirements`, `isPasswordValid`, `validatePassword`). The same rules apply on the server for sign-up completion, profile set-password, password reset, and password change through Better Auth's `before` hook for `/change-password` and `/reset-password`.
- Password creation/change/reset forms render `PasswordRequirements` with live check/cross flags for `8–128 characters`, `Uppercase letter`, `Number`, and `Symbol`, plus `PasswordMatchHint` for confirmation status. Submit buttons stay disabled until the password meets all rules and confirmation matches; change-password additionally requires a current password and a new password different from the current one. Sign-in accepts existing credentials without applying new-password composition rules.

### Email-only account creation and email/password auth

- Create account asks for email only. The email input submits a hashed pending token (`verification`, identifier `email-signup:<normalizedEmail>`) stored for 15 minutes and sends a verification email linking to `/verify-email`. The submit button reads `Send verification link` before sending and `Resend verification link` after a successful send once the cooldown expires.
- `/verify-email?email=…&token=…` validates the token; valid links show the set-password form, invalid/expired/already-registered outcomes show a page-level toast plus heading/recovery links. Saving matching passwords that meet the password rules creates a verified Better Auth user with a credential account, consumes the token, signs the user in, and navigates to `/dashboard`.
- Duplicate sign-up for an existing verified OAuth account is rejected with provider-specific guidance; an existing verified password account is directed to sign in. Pending sign-up requests within the 60-second email cooldown are rate-limited; after cooldown a fresh token is issued and the old link is invalid. If OAuth claims the email, the pending sign-up is invalidated.
- Sign in uses email + password via `authClient.signIn.email` with verified-email requirement. Better Auth config uses `disableSignUp: true`, `requireEmailVerification: true`, reset token TTL 15 minutes, and `revokeSessionsOnPasswordReset: true`.
- Password reset flow:
  - `/forgot-password` uses a server action + shared per-client cooldown, always returns a generic confirmation toast, keeps the form available, and shows permanent sign-in/provider guidance based only on configured providers (hidden when none are configured). Only accounts with an active verified password actually receive mail; OAuth-only accounts get no email and are directed to sign in with their provider and set a password from the profile.
  - Reset links go to `/reset-password?token=…`; the page validates the token on load and shows invalid/expired toast + heading + recovery link for stale links. The reset form tracks password requirements and confirmation, keeps submit disabled until valid, and redirects to `/sign-in-or-create?reset=success` after saving. The success message is a toast and the `reset` query param is cleared while other params remain.
  - Only the newest reset token for an account is valid: creating a new reset token deletes older `reset-password:*` tokens, and the send callback skips sending if its token was already superseded. Reset consumes the token and revokes all sessions; old links fail immediately even before the 15-minute TTL.
- Password management on `/profile`:
  - OAuth-only accounts (`hasPassword: false`) see a **Set password** button that sends a 15-minute confirmation link (`/profile/set-password?token=…`); the password can only be saved after opening it. The set-password form tracks requirements and confirmation; submit stays disabled until valid. On success the new password is persisted, a toast confirms it, and the user returns to `/profile`.
  - Accounts with an active password see the change-password form: current password, new password, confirm, password rules, live requirement flags, match hint, and a disabled submit until valid; new must differ from current. Other sessions are revoked via `changePassword({ revokeOtherSessions: true })`. Success is toasted and fields reset.
  - **Forgot your password?** opens a modal showing the session email, 15-minute expiry, and all-device sign-out warning. Send keeps the dialog open, toasts the sent result, and starts the shared cooldown countdown; after cooldown the button reads **Resend reset link**. Cancel/Escape close while not sending.
- Email subjects/headings are **Verify your email for Podium**, **Set a password for your Podium account**, and **Reset your Podium password** for signup verification, profile set-password, and password reset respectively.

### Unified email-send cooldown

- All email-link sending actions check the same per-client/IP cooldown:
  - public account verification,
  - public forgot-password reset,
  - authenticated profile set-password confirmation,
  - authenticated profile forgot-current-password reset.
- Server marker: `email-send-client-cooldown:<sha256(clientKey)>` in `verification`, created under a transaction advisory lock, `expiresAt = now + 60s`. A second request within the window returns `rate_limited` with remaining seconds. The key comes from `CF-Connecting-IP`, then `X-Real-IP`, then the last `X-Forwarded-For` hop, falling back to `local`; only the SHA-256 hash is stored. Sign-up/profile actions release the reservation when no email is sent (existing account, already-set password, per-user token cooldown, API/SMTP failure); successful sends keep it. Authenticated actions check session/eligibility before reserving.
- Client counter: one browser-level deadline (`podium.email-send-cooldown`, not keyed by email), subscribed via `useSyncExternalStore` and synced across tabs; hook `useEmailSendCooldown` ticks each second, clears on expiry, and survives refresh/remount/navigation. Changing the typed email does not change or reset it. Every countdown-disabled action button uses the exact label `Resend in Ns`; after expiry idle labels return to their action labels (`Send verification link`/`Resend verification link`, `Send reset link`/`Resend reset link`, `Set password`, `Send`/`Resend reset link`). Rate-limited server responses show a toast and seed the countdown from returned seconds.
- Server cooldowns remain authoritative; reset stale-link and per-user secondary cooldowns remain in place.

### Toast feedback and page states

- Root `ToastProvider` renders top-right notifications (max 4, auto-dismiss 6 seconds, dismiss button, `role="alert"` for errors, `role="status"` for warning/success, reduced-motion safe, above modals at `z-[100]`).
- Transient action feedback is always toast-based: validation, auth/OAuth/provider errors, profile name/password/set-password actions, link feedback, sign-out errors, entity creation, forgot/verification/reset requests and successes, reset-password redirect success. No inline `role="alert"`/`role="status"` responses remain in app components outside the toast provider; page-load invalid/expired link notices use `PageToast`.
- Permanent inline structure includes headings, helper/guidance text, recovery links, the auth card, password requirement flags, password-match feedback, and live countdown labels. Loading panels use skeleton fallbacks.

### Sessions, routes, and proxy boundary

- `src/proxy.ts` performs coarse redirects only: `/dashboard*` and `/profile*` without a session cookie redirect to `/sign-in-or-create`; it is not a security boundary. `src/lib/auth/session.ts` validates sessions server-side via `getAuth().api.getSession` and redirects unverified/missing sessions to `/sign-in-or-create`.
- `/sign-in-or-create` validates an existing cookie server-side and redirects verified sessions to `/dashboard`; it does not redirect merely on cookie presence, preventing stale-cookie loops.
- Routes: `/`, `/sign-in-or-create`, `/forgot-password`, `/reset-password`, `/verify-email`, `/profile`, `/profile/set-password`, `/dashboard`, `/api/auth/[...all]`. Landing page keeps the Organization/Workspace/Project cards and one top-right “Sign in or create account” link; old `/sign-in`, `/sign-up`, and `/app` routes do not exist.

## Key source map

- Auth/data: `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/auth/{authorization,permissions,credentials,email-cooldown,email-send-cooldown,email-verification,oauth-accounts,organization-naming,password-reset,password-reset-tokens,profile,request-client-key,session,tokens,use-email-send-cooldown}.ts`, `src/lib/auth/providers/{catalog,config,discord,github,google,helpers,testing,types}.ts`, `src/lib/email/{provider,service,smtp-provider,stub-provider,templates,types}.ts`, `src/lib/{env,entities,pluralize}.ts`, `src/lib/db/{auth-schema,domain,errors,index,schema}.ts`, `src/proxy.ts`.
- UI routes/components: `src/app/sign-in-or-create/*`, `src/app/forgot-password/*`, `src/app/reset-password/*`, `src/app/verify-email/*`, `src/app/profile/*`, `src/app/dashboard/*`, `src/app/page.tsx`, `src/components/{app-header,brand-mark,page-toast,provider-icon,provider-icons,sign-out-button}.tsx`, `src/components/ui/{password-input,password-requirements,toast-provider}.tsx`, `src/app/globals.css`, `src/app/layout.tsx`.
- Dev tooling: `Dockerfile`, `docker-compose.yml`, `docker-compose.dev.yml`, `drizzle.config.ts`, `vitest.config.mts`, `tests/` (flat test directory; DB integration tests skip unless `DATABASE_URL` is set).
- No `README.md` is maintained while this branch is in progress; `001-initial-implementation.md` is the only requested `.dev-history` document.

## Verification

- `pnpm check` (eslint, typecheck, Prettier check), `pnpm test`, and `pnpm build` pass.
- Default `pnpm test`: 7 test files pass, 1 DB integration file skipped; 162 tests passed, 17 skipped (179 total).
- With `DATABASE_URL` loaded from `.env.development`: 8 test files and 179 tests pass, including DB-backed signup/reset/cooldown/latest-token/password-rule/server-hook validation, profile and password flows, personal-organization naming sync, and OAuth provider prompt checks. Resource/team authorization queries and workspace/project flows are not yet covered by DB integration tests.
- Build route list matches the final routes; old `/sign-in` and `/sign-up` routes return 404. `/sign-in-or-create` prerender shell includes the stable `<h1>`; invalid `/reset-password?token=…` renders the invalid-link state. Dev stack health and Mailpit email delivery verified.
- OAuth authorization URLs include `prompt=select_account` for Google/GitHub and `prompt=consent` for Discord, with provider callback URLs; real OAuth round-trip depends on configured provider credentials.

## Deferred items

- Team/grant/invitation management UI and audit logging.
- Account unlinking, passkeys, 2FA, enterprise SSO/SCIM, and magic links.
- Machine authentication, API keys, service accounts, runner tokens, and webhook signing.
- Migration files, production deployment workflow, and broader distributed-abuse protection (proxy/WAF/CAPTCHA/SMTP quotas alongside the app-level per-client cooldown).
