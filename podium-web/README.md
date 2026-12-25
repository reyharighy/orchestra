# Podium Web

Podium is the web control plane for Orchestra. It is a Next.js 16 App Router application using Better Auth, Drizzle ORM, and PostgreSQL.

## Current scope

- Google and GitHub OAuth sign-in through Better Auth. Accounts with the same verified email are linked automatically.
- Every new user receives a personal organization on their first visit to the dashboard. Workspaces and projects are created manually.
- Tenancy hierarchy: `Organization → Workspace → Project`, with `Team` as an access-grant subject rather than a resource container.
- Email/password sign-up is open for any Google or GitHub account; there is no invite or allowlist gate yet.
- Basic dashboard at `/dashboard` to create workspaces and projects and view the hierarchy. Team management, invitations, and grant administration UI are not built yet.
- Authorization is enforced on the server: organization `owner`/`admin` roles manage everything below the organization; workspace and project grants use `admin`, `editor`, or `viewer` roles, including grants inherited through teams.

## Development

Development uses the Docker Compose overlay. PostgreSQL and the app both run in containers, and schema changes are applied with `drizzle-kit push` (there are no migration files).

### First run

```bash
cp .env.example .env.development
# generate a secret and paste it into BETTER_AUTH_SECRET
openssl rand -base64 32
# optional: fill in the OAuth client IDs and secrets (see below)
docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml up -d
```

Open <http://localhost:3000>.

- The dev overlay publishes the app on `127.0.0.1:3000` and PostgreSQL on `127.0.0.1:5433`.
- When the dev server is reached through another hostname or reverse proxy, set `BETTER_AUTH_URL` to that exact origin and list its hostname (no scheme or port) in `ALLOWED_DEV_ORIGINS` so Next.js allows dev resources from it.
- The app container runs `pnpm install`, `pnpm db:push`, and `pnpm dev` when it starts.
- `.env.development` is git-ignored. Never commit credentials.
- If the environment file changes, recreate the app container: `docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml up -d --force-recreate podium-web`.

Useful commands from `podium-web/`:

```bash
# follow app logs
docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml logs -f podium-web

# apply schema changes manually
docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml exec podium-web pnpm db:push

# stop the stack
docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml down

# reset the development database (destructive)
docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml down -v
```

Host-side checks (Node 24 and pnpm 12):

```bash
pnpm check
pnpm test
pnpm build
```

## OAuth setup

Better Auth builds OAuth callback URLs from `BETTER_AUTH_URL`. Set it to the exact origin your browser uses:

- Desktop via localhost: `http://localhost:3000`
- A private HTTPS origin (for example, a reverse proxy or tunnel used from a phone): that exact `https://...` origin

Callback URLs:

| Provider | Callback URL                                 |
| -------- | -------------------------------------------- |
| Google   | `<BETTER_AUTH_URL>/api/auth/callback/google` |
| GitHub   | `<BETTER_AUTH_URL>/api/auth/callback/github` |

If you access the app from more than one origin, register a callback for each origin and use separate OAuth apps or switch `BETTER_AUTH_URL` (and restart the app) per origin. Session cookies are scoped to the origin used for sign-in.

### Google

1. Go to the Google Cloud Console → APIs & Services → Credentials.
2. Configure the OAuth consent screen if prompted (External is fine for development; add your own account as a test user while the app is in testing).
3. Create credentials → OAuth client ID → Web application.
4. Add the origin (for example `http://localhost:3000`) under Authorized JavaScript origins.
5. Add `<BETTER_AUTH_URL>/api/auth/callback/google` under Authorized redirect URIs.
6. Copy the Client ID and Client Secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.development`.

### GitHub

1. Go to GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.
2. Set Homepage URL to `BETTER_AUTH_URL`.
3. Set Authorization callback URL to `<BETTER_AUTH_URL>/api/auth/callback/github`.
4. Register the app, then generate a client secret.
5. Copy the Client ID and Client Secret into `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env.development`.

GitHub allows only one callback URL per OAuth app. To test both localhost and a private HTTPS origin, create a second OAuth app or update the callback URL when you switch origins. Make sure your GitHub account has a verified email so accounts can link by email.

After editing `.env.development`, recreate the app container so the new environment values are loaded. The sign-in page shows "Not configured" for providers without both values.

## Inspecting the database

No pgAdmin is required. You can use `psql` inside the Postgres container:

```bash
docker compose --env-file .env.development -f docker-compose.yml -f docker-compose.dev.yml \
  exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"'
```

Drizzle Studio is available for a GUI view. It listens on `127.0.0.1:4983` and uses an HTTPS certificate generated by `mkcert`; the browser must trust the mkcert CA:

```bash
set -a; . ./.env.development; set +a
pnpm db:studio
# open https://local.drizzle.studio
```

When Studio is exposed only inside a private HTTPS proxy, another device on that network can open `https://local.drizzle.studio?host=<proxy-host>&port=<proxy-port>`; Studio is a full database console and must never be exposed publicly. On the machine running Studio itself, open `https://local.drizzle.studio` without `host`/`port` parameters.

Because the hosted Studio page tries an `http://` probe before falling back to HTTPS, browsers that strictly block active mixed content (for example Firefox without HTTPS-Only Mode) can fail to connect through a remote HTTPS proxy. Enable HTTPS-Only Mode in that browser or use a Chromium-based browser. The browser machine must also be able to resolve and route to the proxy host (being on the private network/tailnet).

## Data model

Better Auth tables (generated by the Better Auth CLI):

- Core: `user`, `session`, `account`, `verification`
- Organization plugin: `organization`, `member`, `invitation`, `team`, `teamMember`

Podium domain tables:

- `workspace`: belongs to an organization; unique slug per organization.
- `project`: belongs to a workspace; unique slug per workspace.
- `access_grant`: subject (`user` or `team`), scope (`workspace` or `project`), and role (`admin`, `editor`, or `viewer`). Grants inherit downward from workspace to project; direct project grants are unioned with inherited workspace grants.

Authorization helpers live in `src/lib/auth/authorization.ts` and `src/lib/auth/permissions.ts`. Session checks and server actions verify access on the server; UI controls are only presentational.

## Deferred

- Team management, invitations, and access-grant UI
- Email verification, magic links, passkeys, 2FA, enterprise SSO
- Machine authentication: API keys, service accounts, runner tokens, webhook signing
- Migration files and production deployment workflow
