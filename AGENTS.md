# Orchestra agent rules

## Commits and pushes require explicit permission

- Never run `git commit` or `git push` unless the user explicitly asks for that action in the current request. This applies even after the task is complete, checks pass, or a `.dev-history` entry has been written.
- Completing work, fixing a bug, or creating files is not permission to commit. Leave changes in the working tree and report what changed.
- A request to commit does not authorize a push. A request to push does not authorize creating a new commit, except for committing the pending `.dev-history` entry required before that push.

## Branching and pull requests

- `main` only receives changes through a pull request from a feature branch. Never commit directly to `main`, merge locally into `main`, or push directly to `main`.
- Create feature branches from an up-to-date `main`. Name branches `<type>/<slug>` using the commit types below, for example `feat/run-registry`, `fix/pipeline-retry`, or `docs/git-rules`.
- One feature per branch. A branch may be reused for a later feature only with a new `.dev-history` entry for that feature.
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
- Leave files under `.dev-history/` out of commit-only requests. Stage or commit `.dev-history/` entries only when the current request explicitly asks to push; see Development history below.
- Do not bypass hooks with `--no-verify` unless the user explicitly asks.
- Never commit secrets, credentials, tokens, `.env` files, private keys, personal data, private URLs, dependencies, build outputs, caches, local databases, logs, or large binaries. This repository is public.
- Never discard uncommitted or untracked user changes with commands such as `git reset --hard`, `git clean -fd`, or `git checkout --` unless the user explicitly asks.
- Do not amend, rebase, reset, or otherwise rewrite history already pushed to `main` or a shared branch without explicit permission.

## Push rules

- Push only when the user explicitly asks. Push only the current feature branch to its matching branch on `origin`. Never push directly to `main`.
- When the user asks to push, commit the pending `.dev-history/` entry for the feature first if it is not already committed, following the commit rules. Do not create any other new commit from a push-only request.
- Never force-push `main`. Force-pushing a feature branch is allowed with `--force-with-lease`; include the reason when reporting it.
- After any commit or push, report the branch, commit hash, and result. If the user asked only for a commit, do not push.

## Development history (`.dev-history/`)

`.dev-history/` is the append-only, chronological record of design and implementation decisions for `orchestra`. It is not a description of the current system. Living documentation such as `README.md` and `docs/` describes the current state and must be updated in place when behavior, architecture, or setup changes.

An entry in `.dev-history/` is a **living guide** while its feature branch is still being worked on, and becomes a **snapshot** once it is merged to `main`.

### Files and naming

- Every entry is a single Markdown file in `.dev-history/` named `NNN-slug.md`.
  - `NNN` is a three-digit, zero-padded sequence number starting at `001`.
  - Use the next number after the highest existing number. Never reuse, skip, or delete a number.
  - `slug` is a short lowercase kebab-case title, for example `001-example-feature.md`.
- No unnumbered Markdown files and no subdirectories inside `.dev-history/`.
- Every feature must have an entry. A feature is a user-facing capability, a module or service, a workflow, or a substantial change to architecture, data model, contracts, or tooling.
- Each entry is tied to the branch that delivered its feature, whether that is a new branch or an existing branch reused for the new work. Record the exact branch name in the entry.
- Reusing a branch does not allow editing an existing snapshot. Create a new numbered entry for the new feature.
- A feature is not complete until its entry is added on its branch.

### Reading before work

Before changing code, a coding agent must:

1. Read this file.
2. Read the latest numbered entry in `.dev-history/`.
3. Read any earlier entries related to the area being changed.

### Living guides and snapshots

- While its feature branch is unmerged, an entry is a **living guide**: it may be revised as the feature evolves.
- Once its feature branch is merged to `main`, the entry becomes a **snapshot**: it is immutable. Never edit, rename, or delete a snapshot already on `main`.
- Before the pull request is merged, the living guide is finalized and its banner is changed from the living guide banner to the snapshot banner.
- A correction or later decision must be recorded in a new numbered living guide that links to the snapshot it corrects, supersedes, or builds on.

### Writing an entry

- Start every entry with a level-one title and the appropriate blockquote banner.
- While the feature branch is unmerged, use the living guide banner:

  > **Living guide. Do not treat this file as a frozen snapshot.** This guide records work on branch `<branch-name>` as of `<YYYY-MM-DD>` and may be revised until the branch is merged.

- Before merging to `main`, replace the banner with the snapshot banner:

  > **Snapshot. Do not edit this file.** This snapshot records work on branch `<branch-name>` as of `<YYYY-MM-DD>`. A correction or later decision belongs in a new numbered file in `.dev-history`, not in this one.

- Every entry must include:
  - the branch name and date;
  - the problem or goal and the scope, including what is out of scope;
  - decisions made and their rationale;
  - what changed or what ships, including the files, modules, or services affected;
  - links to related entries, such as the earlier snapshot it builds on or supersedes;
  - verification performed and its result.
- Keep entries concise and decision-focused. Do not paste large code blocks or command output.
- Never include secrets, credentials, tokens, private keys, personal data, or private URLs. This repository is public.
- Keep every entry self-contained to `orchestra`. Do not reference other projects, organizations, or repositories.
- Update living documentation (`README.md`, `docs/`, architecture documents) in the same change whenever the current behavior, architecture, or setup changes.

### Prohibited actions

- Do not modify, rename, or delete snapshots already merged to `main`.
- Do not create unnumbered Markdown files or subdirectories inside `.dev-history/`.
- Do not add a feature without adding its `.dev-history` entry.
- Do not replace living documentation with `.dev-history` entries.
- Do not stage or commit any file in `.dev-history/` unless the current request explicitly asks to push. A commit-only request must leave `.dev-history/` changes uncommitted in the working tree. When the user asks to push, commit the feature's pending entry first as its own commit before pushing.
