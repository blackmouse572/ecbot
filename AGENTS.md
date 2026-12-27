# ecbot: Agent Guide

AI chatbot platform for Vietnamese businesses, in a pnpm + Turborepo monorepo: NestJS API, React SPA, Python AI service.

## Project map

```
apps/
  api/      NestJS 11 backend: PostgreSQL + MikroORM, Redis, Cloud Tasks, JWT/CASL
  app/      Main React 19 SPA: Vite, Tailwind 4, TanStack Query, React Router v7
  ai/       Chatbot / AI module (see apps/ai/README.md)
  docs/     User docs site: Next.js static export + Fumadocs, en/vi (see apps/docs/README.md)
  edge/     Cloudflare Worker: queues inbound platform webhooks before the API (see apps/edge/README.md)
  mcp/      Ecbot MCP Server, a Cloudflare Worker over the API's /client surface (see apps/mcp/README.md)
packages/
  ui/               @repo/ui: shared components on @medusajs/ui + design tokens
  client/           @repo/client: generated API client
  auth/             shared auth utilities
  agent-blueprint/  @repo/agent-blueprint: chatbot business types, presets and prompt compiler (api + app)
  favicons/         per-environment favicon sets copied into apps at build
  oxlint-config/    typescript-config/   shared configs
e2e/                Playwright end-to-end tests
```

Domain terms (Workspace, Chatbot, Tool, Skill, Customer, ContactPoint, Client credential, ...) are defined in `CONTEXT.md`. Use them as written there when naming code, copy or docs. Decisions that are hard to reverse, and why, are in `docs/adr/` (start at its `README.md`); read the ones in the area you touch before changing it. Coding standards for review (what skills such as `retro` call `CODING_STANDARDS.md`) live in `.github/instructions/*.instructions.md`; add new review rules there.

<important if="you need to run commands to build, lint, test, migrate, or generate code">

Run from the repo root. The full list lives in the root `package.json` scripts.

| Command                                                        | What it does                                                |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| `pnpm setup:local`                                             | Create and fill the local `.env` files, keys and CORS       |
| `pnpm dev` / `pnpm --filter api dev` / `pnpm --filter app dev` | Dev servers (all, API only, SPA only)                       |
| `pnpm build`                                                   | Build all                                                   |
| `pnpm lint` / `pnpm format`                                    | Lint / Prettier                                             |
| `pnpm test:api`                                                | API unit tests (Jest)                                       |
| `pnpm check-types`                                             | Typecheck all workspaces                                    |
| `pnpm e2e` / `pnpm e2e:smoke`                                  | Playwright end-to-end tests (full / smoke)                  |
| `pnpm e2e:edges`                                               | Find cut borders and rings on the main pages (DESIGN.md §5) |
| `pnpm db:migrate:create\|up\|down`                             | MikroORM migrations (api)                                   |
| `pnpm db:seed`                                                 | Seed the database                                           |
| `pnpm generate:client`                                         | Regenerate `@repo/client` after any API DTO or route change |
| `pnpm client:regen`                                            | Same, no local DB (Docker); never hand-edit `types.gen.ts`  |

</important>

<important if="you are implementing a feature or fixing a bug">

- Work test-first: write a failing test (red), make it pass with the simplest code (green), then refactor.
- Ship the minimum code that solves the asked problem: no speculative features, configurability, or single-use abstractions. If 200 lines could be 50, rewrite it.
</important>

<important if="you are setting up or running the project locally, or local sign-in, CORS, API-key, JWKS or Turnstile errors are blocking you">
Invoke the `local-setup` skill. It runs `pnpm setup:local` and asks the user only for credentials.
</important>

<important if="you are writing or editing code under apps/api">
Invoke the `eccho-backend` skill before writing code.
</important>

<important if="you are writing or editing code under apps/app">
Invoke the `eccho-frontend` skill before writing code.
</important>

<important if="you are designing or building UI (screens, components, forms, overlays, copy) in apps/app or packages/ui">
Follow `DESIGN.md`: tokens, type scale, component rules, and the create (FocusModal) and edit (Drawer) patterns. `DESIGN.md` is authoritative for tokens, type, components and patterns; `eccho-frontend/references/design-system.md` stays the source for library picks and motion values. Where they disagree, `DESIGN.md` wins.
</important>

<important if="you are adding or changing a chat channel (Messenger, Instagram, WhatsApp, Threads, Zalo, TikTok, Shopee, Telegram, WeChat, KakaoTalk, API channel, website widget)">
Invoke the `eccho-platform-adapters` skill before writing code.
</important>

<important if="you are building or changing a screen or component in apps/app or packages/ui, reviewing motion, or picking a frontend library">
Motion ships by default: every new or changed screen gets the motion DESIGN.md §7 asks for, in the same PR, without being asked. ecbot's library picks, motion values and design tokens are in `.agents/skills/eccho-frontend/references/design-system.md`. They override the generic values in `emil-design-eng`, `make-interfaces-feel-better`, `pick-ui-library`, `transitions-dev` and the `*-animations` skills.
</important>

<important if="you are working under apps/ai">
Read `apps/ai/README.md` first.
</important>

<important if="you are creating files or splitting code">

- TypeScript-first, kebab-case file names, one class or component per file.
- When a file grows large, split it. When code is reused across apps, move it into a shared package.
</important>

<important if="you are writing UI copy, i18n strings, or LLM prompt templates">
Write natural, human copy with commas, colons, periods, or parentheses. The em dash ("—") reads as machine-written to our non-technical Vietnamese users, so keep it out of product text. For app screen copy (labels, buttons, errors, empty states, toasts), invoke the `clarify` skill. Example names, shops, places and prices follow the reader's language: take them from `docs/example-data.md`, and add a set there before adding a language.
</important>

<important if="you are opening or finishing a feat or fix PR that changes what users see in the app">
Add a "Có gì mới" entry in the same PR: invoke the `changelog-entry` skill. Skip it only for changes users won't notice, and say why in the PR.
</important>

<important if="you are committing, branching, or opening a PR">
Follow `.github/instructions/git.instructions.md`.
</important>

<important if="you are touching packages/ui, packages/client, packages/auth, or monorepo build config">
Read the matching file in `.github/instructions/` (`packages/*.instructions.md`, `monorepo.instructions.md`) before editing.
</important>

<important if="you are adding or editing an agent skill, AGENTS.md, or CLAUDE.md">

- Skill sources live in `.agents/skills/<name>/`; `.claude/skills/<name>` is a symlink to it. Edit only the `.agents/skills/` copy.
- New skill: create `.agents/skills/<name>/SKILL.md` (disclose long reference into `references/`), then `ln -s ../../.agents/skills/<name> .claude/skills/<name>`. The directory name must equal the frontmatter `name`.
- `.agents/skills/` is for building ecbot, never for users. Give every skill you write or copy there `metadata:` with `internal: true` in its frontmatter, so `npx skills add blackmouse572/ecbot` does not offer it. Skills installed with `npx skills add` are already hidden through `skills-lock.json`.
- User-facing skills (for agents driving the Ecbot MCP Server) live in `skills/<name>/` at the repo root, with no `.claude/skills` symlink. Users install them with `npx skills add blackmouse572/ecbot --skill <name>`.
- Never edit a skill listed in `skills-lock.json`: `npx skills update` replaces it with upstream. Put ecbot-specific guidance in our own skills (see `eccho-frontend/references/design-system.md`), and add a newly installed skill's folder to `.prettierignore`.
- Frontmatter must be strict YAML or the `skills` CLI skips the file: quote a `description` that contains `: `.
- Shared guidance goes here in `AGENTS.md`; `CLAUDE.md` only imports it.
</important>
