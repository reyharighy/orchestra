# Orchestra agent rules

## Commits and pushes require explicit permission

- Never run `git commit` or `git push` unless the user explicitly asks for that action in the current request. This applies even after the task is complete, checks pass, or a `.dev-history` document has been updated.
- Completing work, fixing a bug, or creating files is not permission to commit. Leave changes in the working tree and report what changed.
- A request to commit does not authorize a push. A request to push does not authorize creating a new commit.

## Branching and pull requests

- `main` only receives changes through a pull request from a feature branch. Never commit directly to `main`, merge locally into `main`, or push directly to `main`.
- Create feature branches from an up-to-date `main`. Name branches `<type>/<slug>` using the commit types below, for example `feat/run-registry`, `fix/pipeline-retry`, or `docs/git-rules`.
- One feature per branch unless the user explicitly asks to reuse a branch.
- Do not open, merge, or close a pull request unless the user explicitly asks.

## Commit messages

- Use Conventional Commits: `<type>(<scope>): <summary>`, with the scope optional.
- Allowed types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`.
- Write the summary in the imperative present tense, lowercase after the colon, with no trailing period and at most 72 characters.
- Add a body when the reason or context is not obvious from the summary. Explain why, not only what.

## Commit rules

- One commit per logical change. Do not mix unrelated changes or broad refactors into a feature commit.
- A single request may produce more than one commit when the changes separate into distinct logical concerns. Each commit must still represent one self-contained change and follow the commit message rules.
- Stage only files belonging to the requested change. Review `git status` and `git diff --staged` before committing; never blindly stage the whole working tree.
- Before every commit, run the repository's checks when they exist: format, lint, tests, typecheck, and build. In `podium-web`, run `pnpm format`, `pnpm lint`, `pnpm test`, `pnpm typecheck`, and `pnpm build` (or `pnpm check`, `pnpm test`, and `pnpm build` after formatting). Fix failures and rerun; do not commit if any check fails. If a check does not exist, note that in the final report.
- Never create or modify files under `.dev-history/` unless the user explicitly asks in the current request. Leave `.dev-history/` changes out of commits unless the current request explicitly asks to commit/include them.
- Do not bypass hooks with `--no-verify` unless the user explicitly asks.
- Never commit secrets, credentials, tokens, `.env` files, private keys, personal data, private URLs, dependencies, build outputs, caches, local databases, logs, or large binaries. This repository is public.
- Never discard uncommitted or untracked user changes with commands such as `git reset --hard`, `git clean -fd`, or `git checkout --` unless the user explicitly asks.
- Do not amend, rebase, reset, or otherwise rewrite history already pushed to `main` or a shared branch without explicit permission.

## Push rules

- Push only when the user explicitly asks. Push only the current feature branch to its matching branch on `origin`. Never push directly to `main`.
- Do not create or modify `.dev-history/` files during a push request.
- Never force-push `main`. Force-pushing a feature branch is allowed with `--force-with-lease`; include the reason when reporting it.
- After any commit or push, report the branch, commit hash, and result. If the user asked only for a commit, do not push.

## Development history (`.dev-history/`)

- **Explicit request only:** Do not create, add, rename, edit, or delete any file under `.dev-history/` unless the user explicitly asks for that action in the current request.
- Do not automatically create entries for features, fixes, refactors, tooling changes, or "completed" work. Do not create numbered entries as a side effect of implementation or verification.
- `.dev-history/001-initial-implementation.md` is a frozen snapshot of the initial implementation; keep it read-only unless the user explicitly asks to update it. Do not create additional numbered files unless explicitly requested.
- Record only the final implemented behavior; do not include discarded experiments or approaches that were not adopted.
- When the user does request a history file, keep it self-contained to `orchestra`, with no secrets, credentials, tokens, personal data, private URLs, or references to unrelated projects; use clear decision-focused notes and verification results.
- Do not stage or commit `.dev-history/` files unless the user explicitly asks to commit/include them. Push alone does not authorize creating history files or commits.

## Documentation

- Do not create or maintain `README.md` unless the user explicitly asks. It was intentionally removed on this branch; do not recreate or update it automatically.
- Do not add or update other documentation files or comment-only documentation changes unless requested.

## Database and destructive operations

- Never delete, truncate, reset, wipe, or drop data/tables in PostgreSQL, Mailpit, or any application storage unless the user explicitly requests that exact operation in the current request.
- Do not automatically clear the database or Mailpit after changes, tests, or verification. Never run `TRUNCATE`, broad `DELETE`, `DROP`, volume deletion, or `docker compose down -v` on your own initiative.
- Integration tests may clean up only the isolated temporary records they create, as built into the tests; never wipe unrelated database tables or mailboxes. If the user asks for cleanup, do it only then.

## Verification and environment boundaries

- Keep the app free of environment-specific access infrastructure such as Tailscale packages, identity headers, Funnel/serve configuration, hardcoded private hostnames, or private provider URLs. Use generic environment variables only.
- Prefer scoped verification; do not mutate user data to make checks pass.
