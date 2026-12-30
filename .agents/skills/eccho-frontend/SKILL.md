---
name: eccho-frontend
description: "Rules, folder layout, and reference routing for the ecbot `apps/app` React SPA. Use for any work under `apps/app/**`: pages and routes, data fetching and mutations, forms, create/edit modals, list tables, UI components and styling, permission gating, translations."
metadata:
  internal: true
---

# ecbot Frontend (`apps/app`)

React 19 + Vite SPA: Tailwind 4, TanStack Query v5 (server state), React Router v7 data router, Jotai (client state), CASL (authz), React Hook Form + Zod (`zod/v4`), `react-i18next`, `@repo/ui` on `@medusajs/ui`. API access through the generated `@repo/client`.

**Workflow**: (1) read the matching doc from [References](#references), (2) copy the nearest existing route feature as a template, (3) apply every rule below whose condition matches your change. Done means each matching rule holds in the diff.

## Route feature folder

```
src/routes/chatbot/
├── chatbot-list/        list page (+ loader.ts); index.ts exports { Component, loader }
├── chatbot-create/      create page (RouteFocusModal)
├── chatbot-details/     detail page (+ loader.ts, breadcrumb.tsx)
├── chatbot-edit/        edit page (RouteDrawer)
├── components/          shared feature components
├── constants.ts
└── schemas.ts           Zod schemas + inferred form types
```

Router tree: `src/routes/route.tsx`. API hooks: `src/hooks/api/<resource>.ts`. Query-key factory: `src/libs/query-factory.ts`. Route modals: `src/components/modals`. Translations: `src/i18n/translations/{region}.json`.

<important if="you are fetching data, adding an API hook, or writing a mutation">

- Server state lives in TanStack Query; client-only state in Jotai. Fetched data never goes into `useState` or an atom.
- API calls go through hooks in `src/hooks/api/<resource>.ts` wrapping `@repo/client`. When an endpoint is missing from the client, run `pnpm generate:client`.
- Keys come from `queryKeysFactory`; mutations invalidate the affected list/detail keys `onSuccess`.
- API types come from `@repo/client`; re-export them from the resource hook (`export type { XResponseDto }`).
- Handle `isLoading` / `isError` on every query.
- Read [references/tanstack-query.md](references/tanstack-query.md).
</important>

<important if="you are adding a page, route, loader, or breadcrumb">

- Each page folder has an `index.ts` barrel exporting `Component` (+ `loader` / `Breadcrumb`). Register it in `route.tsx` with `lazy: () => import("./<feature>/<page>")`. Loaders prime the shared `queryClient`.
- Paths come from the `ROUTES` constant in `src/routes/constants.ts`.
- Every page renders inside `SingleColumnPage` or `TwoColumnPage` from `@repo/ui/layout`, which render `<Outlet/>` for child modal routes.
- Read [references/react-router.md](references/react-router.md).
</important>

<important if="you are building a create or edit flow">
Create = `RouteFocusModal`, edit = `RouteDrawer` (from `@/components/modals`). After a successful mutation call `useRouteModal().handleSuccess()` and show a toast. Read [references/react-router.md](references/react-router.md).
</important>

<important if="you are building a list or table screen">
Use `useDataTable` + `_DataTable` with `use-*-table-columns` / `-filters` / `-query` hooks. Follow the list shell in DESIGN.md ("Lists and tables"): title equals the sidebar label, one primary create button top right, "Thêm bộ lọc" left and search plus the sort button right (`orderBy`; column titles never sort, lint `ecbot-ui/no-column-header-sort`), at most six columns at 1440px, row actions in a ⋯ last column. Read [references/table-list.md](references/table-list.md).
</important>

<important if="you are showing a date or time">
Use `useDate` (`@/hooks/use-date`) or `ShortDateCell` / `DateCell` / `CreatedAtCell` from `@repo/ui/table`, never `toLocaleDateString`, `toLocaleTimeString` or `Intl.DateTimeFormat` (lint: `ecbot-ui/no-hand-formatted-dates`). 24-hour clock, workspace timezone, "-" for no date. DESIGN.md, "Dates and times".
</important>

<important if="you are showing a state, a status or a category">
States use `StatusBadge` with the DESIGN.md §3 ramps. Categories (business type, agent, channel, role) are neutral chips with an icon; count badges are neutral; empty states use the page's own icon. Never show a raw code, enum, UUID or timezone id (DESIGN.md §2).
</important>

<important if="you are handling an error, a failure or a delete">
Say what failed and how to fix it; route errors stay inside the shell with "Thử lại" and "Quay lại"; a restorable delete happens at once with a "Hoàn tác" toast. DESIGN.md, "Errors and recovery".
</important>

<important if="you are building a form">
Zod schema in `routes/<feature>/schemas.ts` + `zodResolver` + the `@repo/ui` `Form` compound components. Read `.github/instructions/app/forms.instructions.md`.
</important>

<important if="you are composing or styling UI components">

- Reach for `@repo/ui` first, then `@medusajs/ui`. Style with `ui-` design tokens (`bg-ui-bg-base`, `text-ui-fg-subtle`, ...) and `clx` from `@medusajs/ui`.
- Items sit inside their Group (`SelectItem` in `SelectGroup`, ...); custom triggers use `asChild` (Radix) or `render` (Base UI); every modal has a `Title` (`sr-only` is fine); `Button` shows pending state by composing `Spinner` + `disabled`.
- Nothing may cut a border or ring: a clipping parent needs room for its children's rings, and a child reaching a card's rounded corner inherits the radius (DESIGN.md §5, "Cut edges"). After a layout change, run `pnpm e2e:edges` with the app running.
- Read [references/ui.md](references/ui.md) and [rules/composition.md](rules/composition.md).
</important>

<important if="you are showing code (embed snippet, JSON, request, tool input or output)">
Use `CodeView` from `@repo/ui/components` with the language (`valueCode()` from `@/utils/value-code` for tool values). Never a bare `<pre>` or Medusa's `CodeBlock` (lint: `ecbot-ui/no-raw-code-block`). DESIGN.md, "Code".
</important>

<important if="you are adding a multi-line text field">
Pick by who reads it (DESIGN.md, "Text fields"): a customer reads it → `PlainTextEditor`; the agent reads it as instructions or knowledge → `TipTapEditor`; only the team reads it (notes, descriptions, JSON) → `NoteTextarea`. Lint blocks `Textarea` from `@medusajs/ui`. In tests, mock the editor module with a `<textarea>` to type into it.
</important>

<important if="you are adding user-facing text">
Render every string with `t()` from `react-i18next`, keys in `src/i18n/translations/{region}.json`. Follow `.claude/rules/i18n.md` and the DESIGN.md §2 Glossary (Nhãn, Hủy, Xóa, Tỷ lệ, Kết nối kênh); the "vi glossary" test in `src/i18n/i18n.test.ts` enforces the spellings. Hide options that can't be used instead of greying them out as "Sắp có".
</important>

<important if="you are gating UI by permission">
Use CASL `<Can I=… a=…>` for rendering and `ability.can(...)` for logic. Read `.github/instructions/app/state-and-authorization.instructions.md`.
</important>

<important if="you are declaring a constant or type">

One concern per file, colocated in the feature folder. A component or hook file declares the component or hook only.

| Declaration                                 | Lives in                         |
| ------------------------------------------- | -------------------------------- |
| Feature constants (page size, option lists) | `routes/<feature>/constants.ts`  |
| Route path tokens                           | `routes/constants.ts` (`ROUTES`) |
| Zod schemas + `z.infer` form types          | `routes/<feature>/schemas.ts`    |
| Feature types                               | `routes/<feature>/types.ts`      |
| Types shared across features                | `src/types/<domain>.ts`          |
| API request/response types                  | `@repo/client` (generated)       |

Components are typed `FC<Props>`. Reserve `any` for genuinely dynamic payloads, with a comment saying why.
</important>

<important if="you are building or changing a screen or component, adding animation or UI polish, or picking a new frontend library">

- Motion ships by default: a new or changed screen gets its entrance and state-change motion in the same PR (DESIGN.md §7). Run `find-animation-opportunities` on the screen and build what passes its gate.
- Read [references/design-system.md](references/design-system.md): ecbot's library picks, motion values, easing tokens and `ui-` color tokens. It overrides the generic values in the upstream craft skills (`emil-design-eng`, `make-interfaces-feel-better`, the `*-animations` skills, `pick-ui-library`, `transitions-dev`), which you still use for the craft itself.
</important>

## References

Read the matching reference before writing code. The `references/` files are the source of truth. Forms, Jotai/CASL and component conventions are documented only in `.github/instructions/app/`.

| Task / area                                                                  | Reference                                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Queries, keys, mutations, invalidation, loaders                              | [references/tanstack-query.md](references/tanstack-query.md)                                           |
| Router tree, lazy modules, loaders, breadcrumbs, create/edit modals          | [references/react-router.md](references/react-router.md)                                               |
| List/table screens                                                           | [references/table-list.md](references/table-list.md)                                                   |
| `@repo/ui` + `@medusajs/ui`, design tokens                                   | [references/ui.md](references/ui.md)                                                                   |
| Library picks, motion, easing and color tokens                               | [references/design-system.md](references/design-system.md)                                             |
| Component composition                                                        | [rules/composition.md](rules/composition.md)                                                           |
| Forms                                                                        | `forms.instructions.md`                                                                                |
| Jotai & CASL                                                                 | `state-and-authorization.instructions.md`                                                              |
| Component conventions                                                        | `react.instructions.md`                                                                                |
| Agent builder: profile questions, business-type presets, live prompt preview | `@repo/agent-blueprint` (`packages/agent-blueprint`), `docs/adr/0017-agent-profile-compiled-prompt.md` |

Backend this app calls: the `eccho-backend` skill.
