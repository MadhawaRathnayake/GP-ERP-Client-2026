---
name: frontend-code
description: How GP ERP frontend code is written. Use whenever writing, changing, reviewing or debugging any file in GP-ERP-Client (src/, e2e/): folder layout, file layout, naming, components, data hooks, comments, spacing. Read it before the first edit.
---

# Frontend code: simple, local, the same everywhere

The goal: anyone, a new developer or an agent, opens one file and understands it without opening others, and every
file reads the same way. When two goals clash, choose in this order: **correct → fast → simple to read → short**.

## Principles

1. **Simplest form (KISS).** Plain functions, plain props, plain `if`. No clever generics, factories, wrappers, HOCs,
   context or state libraries. Write what the screen needs today (YAGNI), not what it might need.
2. **One way everywhere.** If code can be written several ways, use the way the reference files use. Depart only for
   performance or correctness, and say why in a comment.
3. **Locality over DRY.** A page reads top to bottom on its own. Small helpers (`splitPhones`, `toFormValues`, date
   formatting, class strings) are **copied into each page that needs them** — on purpose. Only these are shared:
   generic UI used by two or more features (`src/components/`, ask first), infrastructure (`src/app/`, `src/lib/`),
   and anything that must be identical everywhere (money preview `documentAmounts.ts`, `lineForm.ts`, permission keys).
4. **The server decides.** The client never owns a business rule. Money, VAT, stock, status changes and permissions are
   checked by the server; the screen only previews and hides what can't be done. A copied rule (like `allows` on a
   troubleshoot) says in a comment which server file it mirrors.
5. **Names say what things do** (`saveSupplier`, `removePart`, `hiddenParts`), so the code needs few comments.
6. **Strict types.** TypeScript strict, no `any`, no `@ts-ignore`, no `as unknown as`. Types come from the feature's
   `types.ts`, matching the server's response.

## Folders

```
src/pages/<Feature>/     one folder per feature, everything for it
  <Name>Page.tsx         list, detail, create, edit pages; Create<Name>Page.tsx also exports the shared <Name>Form
  <Name>Document.tsx     its PDF (react-pdf, lazy-loaded)
  api.ts                 API calls and TanStack Query hooks
  types.ts               its data types, labels and small pure helpers about its data
  live.ts                live-list setup (only for live lists)
src/pages/MoneyDocuments/ every document with amounts; shared amount files at its top
src/components/          generic UI used by several features (ui/ is shadcn, never edited by hand)
src/app/                 infrastructure: layout, auth, master data, settings, live events, company.ts (the
                         company's details: every page and PDF reads them from here, never types them)
src/lib/                 http, list params, cn()
```

- Import with `@/…`; `./` only inside the same feature folder.
- **A page file exports pages (and its form), nothing for other features.** Something another feature needs (a status
  label, a progress bar, a confirm action) lives in that feature's own small file (`<Name>Status.tsx`) or in
  `types.ts`, never in a `…Page.tsx`: importing a page file from another page pulls that page into the other's download.
- No new folders, no `utils/`, `helpers/`, `hooks/` or `shared/` folders inside a feature.
- Create pages are `/<feature>/create`; every page is a `lazy(…)` route in `router.tsx`.

## Inside a page file (reference: `pages/Suppliers/CreateSupplierPage.tsx`)

In this order, one blank line between the parts named below:

1. **Imports**, one block.
2. **Supporting plain functions** (parsing, converting, formatting), a blank line between each.
3. **Constants**: zod schema, option lists, class strings, so the JSX stays short. Constants of 1 to 3 lines sit
   together; a longer one (an object, a schema) has a blank line before and after.
4. **Types** (`type X = …`) together; **interfaces** (every component's props) a blank line between each.
5. **The exported page**, then a shared form (`<Name>Form`) if any. Inside, in this order:
   1. variables from props, then every hook (app hooks `useCan`/`useFormat`, standard hooks, API hooks) — **one
      block, no blank lines, all hooks before any worked-out value**;
   2. worked-out values (incl. a derived `useMemo`), a blank line before each;
   3. the functions that do the work, a blank line before each;
   4. a blank line, then one `return` with the whole page. No blank lines inside JSX.
6. **Sub-components** (sections, fields, dialogs) after the page, a blank line between each.

No blank lines inside a function body, an object, a call or JSX beyond the rules above. Empty lines hold no spaces.

## Components

- Make a component when a piece is reused or hides detail the reader doesn't need — not to make a file shorter.
- Used by one page: stays in that file. Generic and used by a second feature: `src/components/` (ask first). Check
  `components/` before writing anything new.
- A file that exports components exports only components (and types); constants go in a `.ts` file.
- Keep state as low as possible, so typing in one field doesn't re-render the whole page.

## `api.ts` (reference: `pages/MoneyDocuments/Quotations/api.ts`)

- Plain calls first, then hooks, each in order: fetch list → fetch one → create → update → delete → other actions →
  helpers.
- One full `useMutation` per hook with its own `mutationFn`, `onSuccess` (refresh, `toast.success`) and `onError`
  (`toast.error`). Repeated lines are fine; no mutation factories.
- Shared slow-changing data sets `staleTime` and a `gcTime` of about twice it, never `staleTime` alone.
- Live lists (documents, master data) load once (`staleTime`/`gcTime: Infinity`), are kept fresh by `live.ts`, and
  their mutations patch the list with `setQueryData`, never invalidate it.

## Money

Amounts shown for a saved record are the server's, formatted only with `format.money`. A form's totals are a preview
(`documentAmounts.ts` / `lineAmounts`), never sent as totals and never written into cached data.

## Styling

Tailwind and shadcn only: no CSS files, no inline `style`, theme tokens only (no raw colours, no `dark:` colour
overrides). Icons from `lucide-react` with the `Icon` suffix. Double quotes, no semicolons. Named exports; file name =
component name.

## Comments

Only the *why* a future reader needs to change the code correctly (a server rule, a performance reason, a surprising
case). No history, no dates, no counts that go stale, no restating the code.

## Before reporting done

`npm run build` and `npm run lint` pass. Say what you checked and what you didn't.
