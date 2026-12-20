# GP ERP — Agent & Developer Guide

Read this whole file before changing anything. It is the single source of truth for how this app is built.

## Principles of this ERP (mandatory, read first)

GP ERP holds the company's money and stock. Every design and every change follows these three, in this order:

1. **No wrong.** Nobody can do something wrong, by accident or on purpose: every penny balances, stock matches,
   nothing breaks the rules of a document's life. The server enforces every rule (money, VAT, stock, status changes,
   permissions, which records may be linked); the screen helps, but it is never the only guard.
2. **Mistakes can be corrected.** Nobody is perfect. A user who made a mistake can put it right through a proper
   correcting action (edit a draft, cancel, reverse, adjust), and the system keeps a record of who, when and why.
   A finished document is never silently rewritten.
3. **Foolproof.** Anyone can work the app without training, and screens prevent mistakes before they happen: they
   offer only valid choices (e.g. on an IR, once a supplier is chosen, only the products bought from that supplier),
   use sensible defaults, and use plain words.

**Who uses it, and what each needs first:**

| Team | Works on | Needs |
|---|---|---|
| Sales | quotations, invoices | create quotations fast; right customer, product, price and stock |
| Procurement | internal requisitions, purchase orders | the supplier's products, stock levels |
| Warehouse (Zebra TC21 phones) | delivery notes, GRNs, serial numbers | verify and record deliveries quickly on a small screen |
| Management and Finance | overviews, reports | accurate figures they can trust |

**Speed and load:**

- After pressing Sign in, the user is inside the app at once. Nothing blocks the first screen; data loads behind it.
- Master data (customers, suppliers, products) is always ready for every user, whatever their team.
- Documents keep growing (28,585 invoices in December 2026, more every day). A design must stay fast at many times
  today's numbers, and keep the load on the server low.
- The app stays lightweight, and its code simple and direct.

**Money (never change a value):**

- The server is the only source of an amount that is saved: it calculates with `Prisma.Decimal` and stores
  `Decimal(14, 2)`. Totals, VAT, discounts and costs shown for a saved record are the server's numbers, shown as they
  are, formatted only with `format.money`.
- Amounts the client calculates (a form's totals, a VAT preview) are previews only. They are never sent to the server
  as totals and never written into cached data. The quotation and invoice forms preview with `pages/MoneyDocuments/documentAmounts.ts`,
  an exact copy of the server's `#money/documentAmounts.ts` (rules: `../GP-ERP-Server/docs/decisions/document-amounts.md`;
  `npm run check:amounts` proves the copy and the shared examples): never edit it here alone. They send the total they
  showed as `expectedGrandTotal`, a check only: when the server's differs it saves nothing and the form shows
  `TotalsChangedDialog`. Other forms still preview with `lineAmounts` (`pages/MoneyDocuments/lineForm.ts`), matching their
  server's version 1.
- Loading, caching, syncing, merging and showing data never round, convert or recalculate an amount. A cached row
  holds exactly what the server sent.
- Rounding rules, VAT calculation, decimal precision and how amounts are stored or sent change only with the user's
  explicit approval, and with tests that prove the old and new results match where they should.

**Agents:** do the right thing for performance and accuracy, not what pleases the person asking. Disagree when a
request or idea is wrong, and say why.

## Never delete data (mandatory, above every other rule)

The company's data was lost once by an agent's delete. It must never happen again.

1. **Never delete, remove, truncate, drop, overwrite or reset data, anywhere**: the database (`DELETE`, `TRUNCATE`,
   `DROP`, `deleteMany`, `delete`, an `UPDATE` that blanks or replaces values, `prisma migrate reset`, `db push
   --force-reset`, dropping or recreating a database or schema), backups (`C:\mongo-backups` and any other), files
   the user made, uploads, Redis, browser storage, Contentful, Postman or any other service. Not for test data, not to
   "clean up", not to re-run an import, not to make a script or a test pass, not even when it looks harmless.
2. **Only the user deletes.** If a task seems to need a delete, stop and tell the user exactly what would be removed and
   why. Do nothing until the user, in their own message, explicitly approves that one delete. An approval covers only
   that delete, never the next one.
3. **Repairs and imports only add.** A restore or import inserts what is missing and leaves every existing row as it is.
   A script that would delete or replace rows to start over is not written or run.
4. **Read before you write.** Before any command that writes to the database, check what it touches (`SELECT` first),
   and say what it will change. Prefer read-only queries; use a transaction for writes so a failure leaves nothing half
   done.
5. Code that deletes as a feature (a user deleting a draft through the app, soft deletes) is fine to write; running it
   against real data yourself is not.

## Rules for AI agents (mandatory)

1. **Small, focused changes only.** Change only the files the task needs. Do not refactor, rename, move, reformat, or "clean up" other code unless the user explicitly asks for it.
2. **Ask before broad changes.** If a task seems to need changes across many files, new infrastructure, a new dependency, or a change to anything in "Infrastructure" below, stop and explain the plan first. Implement only after the user approves.
3. **Do not build infrastructure.** Layout, routing, data fetching, top bar, tables, forms, toasts, search, themes and the detail-page building blocks already exist. Reuse them. Do not add state libraries, new folders, wrappers, or abstractions. A new shared component follows "Components: when to split" below and needs the user's approval.
4. **Keep it minimal.** Write the least code that solves the task. Match the style of the surrounding code.
5. **Verify before reporting done:** `npm run build` and `npm run lint` must pass. Say what you checked and what you did not.
6. **Git is read-only.** Allowed: commands that only read (`git status`, `git diff`, `git log`, `git show`, `git blame`, `git branch` without arguments). Prohibited: anything that changes the repository or its history (`commit`, `push`, `pull`, `fetch`, `merge`, `rebase`, `reset`, `checkout`/`switch`, `restore`, `stash`, `add`, `rm`, `tag`, `branch -d/-m`, `cherry-pick`, `revert`, `clean`, `remote`, `config`, `gh pr create`, …), even if a task seems to need it. Leave changes uncommitted; the user commits.
7. **Challenge before changing.** Priorities: performance first, looks second, then other best practices (accessibility, consistency, maintainability). If a requested change goes against them, or you know a better way, say so and suggest the alternative **before** changing any code; implement only after the user decides.

## Permissions for a new feature (mandatory)

- **Every new page or feature uses its own permission keys**, `<SCREEN>.VIEW / CREATE / EDIT / DELETE` (e.g.
  `CATEGORIES.*` for categories). Never reuse another feature's keys (not `PRODUCTS.*` for categories), even when the
  page sits under another section's URL. Otherwise an admin can't grant it separately in the role editor.
- The keys are defined by the backend (`../GP-ERP-Server/src/platform/security/permissions.ts`). If the keys the
  feature needs aren't there yet, **stop and tell the user** that the backend must add them first. Don't fall back to
  existing keys.
- When they exist, add them to `PermissionKey` in `src/app/auth.ts`. This is an expected edit, not an infrastructure
  change. Then use them everywhere: the route's `<RequirePermission>`, the sidebar link's `permission`, and `can(…)` on
  every create / edit / delete button.
- The role editor lists permissions from `GET /permissions`, so new keys appear there automatically, grouped by screen.
  Super Admin (the system role, `isSystem`) has them at once; other roles get them when an admin ticks them. Say so
  when you report done.
- Full walkthrough of a new feature across both repos (backend and frontend files, Suppliers example):
  `../GP-ERP-Server/ADDING-A-FEATURE.md`.

## Stack

Vite + React 19 + TypeScript (strict, no `any`) · Tailwind CSS v4 · shadcn/ui (Radix) · TanStack Query · React Router 6 · axios · react-hook-form + zod · sonner (toasts) · lucide-react (icons). Package manager: **npm**.

## Commands

```bash
npm install       # once
npm run dev       # dev server, http://localhost:5173
npm run build     # type-check + production build (must pass)
npm run lint      # eslint (must pass)
```

Copy `.env.example` to `.env` and set `VITE_API_URL` when a backend exists (defaults to `/api/v1`).

## Folder map

```
src/
├─ pages/            ← YOUR WORK GOES HERE. One folder per feature, holding everything for it:
│  └─ <Feature>/
│     ├─ <Name>Page.tsx    ← the page and its sub-pages (create, detail, edit), dialogs
│     ├─ api.ts            ← API calls + TanStack Query hooks
│     └─ types.ts          ← data types for the feature
│  └─ MoneyDocuments/      ← every document with amounts: Quotations, Invoices, RepairInvoices, WarrantyInvoices,
│                            PurchaseOrders. The shared amount files sit at its top (README.md lists them); these
│                            documents use them and never calculate or lay out amounts on their own
├─ router.tsx        ← every route, in one place
├─ components/
│  ├─ DataGrid.tsx       ← the one table for every list loaded whole: search, sorting, pagination, actions
│  ├─ PagedList.tsx      ← the table for a list searched and paged on the server (the overviews)
│  ├─ Pagination.tsx     ← the footer of DataGrid and PagedList
│  ├─ LifecycleBar.tsx   ← a record's whole life as steps: a bar (detail page) or step columns (table)
│  ├─ DocumentLink.tsx   ← a document's number on another screen: a link if the user may open it
│  ├─ TopBarActions.tsx  ← put page buttons/search in the top bar
│  ├─ TopBarButton.tsx   ← BackButton, TopBarButton, PdfButtons: every button in the top bar
│  ├─ SearchInput.tsx    ← search box bound to ?q= in the URL
│  ├─ PageLoader.tsx     ← the in-page loader with a quote (`lib/loadingQuotes.ts`), invisible for the first 400 ms
│  ├─ DetailCard.tsx     ← detail page blocks: DetailCard, Field, Empty, StatTile, DetailSkeleton
│  ├─ DetailRows.tsx     ← DetailSection and DetailRow: label and value rows with Copy (customer, supplier pages)
│  ├─ ConfirmButton.tsx  ← top-bar button that confirms in a dialog before it acts
│  ├─ ReasonButton.tsx   ← the same, for actions that need a reason (reject, cancel)
│  ├─ ApprovalHistory.tsx ← every approve and reject decision of an IR, PO or stock transfer
│  ├─ StatusPill.tsx     ← coloured status/type label
│  ├─ BranchFilter.tsx   ← My branch / All branches / one branch, on document lists and overviews
│  ├─ WarehouseSelect.tsx ← the warehouse a worker picks where goods are handled
│  ├─ PickerDialog.tsx   ← picking a record: PickerDialog (search + grid) and PickerField (the form field)
│  ├─ FormSection.tsx    ← `RequiredMark` (the required-field star), and the old form sections still used by document forms
│  └─ ui/                ← shadcn components (generated; do not edit by hand)
├─ app/              ← Infrastructure (layout, providers). Rarely touched.
│  ├─ auth.ts             ← signed-in user (`useMe`), `useCan(permission)`, login/logout, `PermissionKey`
│  ├─ masterData.ts       ← customers, suppliers, products: loaded at sign-in, `useMasterData(lists)`
│  ├─ browserStore.ts     ← master data saved in the browser (IndexedDB), per user, 7 days; `loadSavedList`
│  ├─ settings.ts         ← company settings, `useFormat()` for money and dates
│  ├─ theme.ts            ← light/dark/system (`useAppearance`) and the scenes (pictures behind login and app)
│  └─ layout/navigation.ts ← sidebar links, each with the permission it needs
└─ lib/
   ├─ http.ts        ← axios instance `http`, `ApiError`, `fetchAll` for paginated lists
   ├─ listParams.ts  ← `useListParams()`: a server-paged list's search, page, size and filters in the URL
   └─ utils.ts       ← `cn()` class-name helper
```

Import with the `@/` alias (`@/components/...`), never long relative paths.

## Infrastructure (already done — do not rebuild)

| Need | Use | File |
|---|---|---|
| Page layout (sidebar + top bar + content) | automatic for every route | `app/layout/AppLayout.tsx` |
| Add a URL | a `lazy(…)` page and its route in the router (pages download when first opened) | `router.tsx` |
| Detail page building blocks | `DetailCard`, `Field`, `StatTile`, `DetailSkeleton`; `StatusPill` for status labels (see `CustomerPage.tsx`) | `components/DetailCard.tsx`, `components/StatusPill.tsx` |
| Add a sidebar link | one line in `appPages` (with its `<SCREEN>.VIEW` permission) | `app/layout/navigation.ts` |
| Show/hide by permission | `const can = useCan()` → `can("PRODUCTS.DELETE")` | `app/auth.ts` |
| Money and dates | `const format = useFormat()` → `format.money(n)`, `format.date(iso)` | `app/settings.ts` |
| Signed-in check | automatic: AppLayout sends signed-out users (any 401) to `/login?redirect=…` | `app/layout/AppLayout.tsx`, `app/providers.tsx` |
| Page needs a permission | wrap the route element in `<RequirePermission permission="…">` (shows "no access") | `app/RequirePermission.tsx` |
| A create or edit form that picks master data | inside its `RequirePermission`, wrap the page in `<RequireMasterData lists={["customers", "products"]}>` (the lists it picks from): the form opens once they're loaded from the server, `PageLoader` until then. Master data starts loading at sign-in (`useMasterData(allMasterLists)` in AppLayout), so the wait is usually none | `app/RequireMasterData.tsx`, `app/masterData.ts` |
| Waiting for a page (in the page area) | `<PageLoader />`: invisible for 400 ms, then pulsing dots and a quote from `lib/loadingQuotes.ts`. Also the fallback while a page's code downloads | `components/PageLoader.tsx` |
| 404 / no access / record not found | `NotFoundPage`, `NoAccessPage`, `<QueryError error={…} />` for a failed detail query | `components/StatusView.tsx` |
| A list an admin sets up is empty (Admin → Dropdowns: sales managers, technicians, item verifiers / issuers) | `<SetupNeeded blocks="create a quotation" list="Sales manager on quotations" />` in place of the page (checked before the form shows, so nobody fills a form they can't save), or `inline` in a dialog; `reason` when the list isn't empty but nobody in it may be picked. It says what is blocked and asks the user to contact an administrator; an admin who can change the list gets a button to it. Never a quiet hint telling users to go to an admin screen | `components/StatusView.tsx` |
| Buttons/search in the top bar | `<TopBarActions>` | `components/TopBarActions.tsx` |
| Buttons in the top bar | `<BackButton to label />` first, then `<TopBarButton icon label tone? to? />` (tone `main` / `soft` / `danger`; icon only on phones; works as a dialog trigger). Only for top-bar buttons | `components/TopBarButton.tsx` |
| A document's PDF (quotation, invoice, IR, PO, GRN) | `<PdfButtons fileName document={() => import("./XDocument").then((m) => <m.XDocument … />)} />` in the top bar: Preview PDF (a dialog) and Download PDF; the PDF file and library load only on click. No embedded viewer on the page | `components/TopBarButton.tsx` |
| Search box | `<SearchInput />` (reads/writes `?q=`) | `components/SearchInput.tsx` |
| Table / list | `<DataGrid columns query label rowHref? rowActions? found? rowFilter? />` | `components/DataGrid.tsx` |
| A document list's window and Advanced search | The list hook loads `fetchAll(path, { since: listSince })` (the last 3 months plus older ones still open) and merges with `mergeRows(list, rows, madeSinceWindow)` (and `inList: madeSinceWindow` in `live.ts`), so an old document never joins it. `const advanced = useAdvancedSearch()`, a `use<X>Search(advanced.query, { limit: advanced.limit })` hook over the server's `q` (every word of 3+ characters must match; the newest 250 / 500 / 1,000 and the total), `<AdvancedSearchButton search={advanced} />` after the search box (its ✎ picks the limit, `?max=`), `found={…}` on the `DataGrid`, and last in the top bar `<ListWindowInfo loaded total label />` with the count from a `use<X>Count()` (`limit: 1`, refreshed by the live stream). Invoices are the reference (`pages/MoneyDocuments/Invoices/`); the other documents follow (`../GP-ERP-Server/docs/plans/list-loading.md`) | `lib/listParams.ts`, `app/liveList.ts` |
| List searched and paged on the server (too big to load whole) | `const list = useListParams()` (search debounced, `page`, `limit`, filters with `list.choice(name, labels, fallback)` / `list.set`, all in the URL), a query with `placeholderData: keepPreviousData`, then `<PagedList query params={list} columns label rowHref />` (columns: `{ id, header, cell, className? }`, built in `useMemo`). Looks like `DataGrid`. See `SalesOverviewPage.tsx` | `components/PagedList.tsx`, `lib/listParams.ts` |
| A document list's or overview's branch filter | `const branch = useBranchFilter()` (`?branch=`: left out = the user's own branch, `all`, or a branch id) and `<BranchFilter filter={branch} />`: in the top bar after `AdvancedSearchButton` on a document list, with `rowFilter={branch.matches}` on its `DataGrid` (filters the loaded window in the browser; Advanced search still finds every branch); next to the other filters on an overview, sending `branch: branch.branchId` to the server. Lists open on the user's branch; everyone may pick any branch (a convenience, not a permission) | `components/BranchFilter.tsx`, `lib/listParams.ts` |
| A record's whole life as steps | Detail page: `<LifecycleBar steps label />`. Table: a "Progress" column with `<LifecycleTrack steps slots />` (a short bar, one segment per step, its name, date and person on hover) and `<LifecycleStage steps label />` for the stage in words; `slots` are every step of the lifecycle, so the segments line up in every row. The server works out each step's state (`done` / `current` / `stopped` / `pending`), the page only words it | `components/LifecycleBar.tsx` |
| A document's number on another screen | `<DocumentLink permission to note? />`: a link for users with the document's VIEW, plain text for the others | `components/DocumentLink.tsx` |
| Pick the warehouse where goods are handled | `<WarehouseSelect value onChange />` (the warehouses that aren't deleted; other props go to the trigger, so it works in a `FormControl`): GRN delivery form, GRN serials, invoice scan page, delivery note verifier, Adjust stock. The two TC21 scan pages remember it on the phone (`readScanWarehouse` / `saveScanWarehouse` in `pages/SerialItems/scanning/scan.ts`); the invoice scan page locks it to where its scanned units are. A warehouse's name: `useWarehouseName(id)` (`pages/Admin/api.ts`) | `components/WarehouseSelect.tsx` |
| Find the invoice an item was sold on | `InvoiceLookup` (one exact serial or document number; one unit found is picked at once) and `InvoiceFinderDialog` (Advanced search: any details together, a card per finalized invoice to pick the item from; an old-system invoice with no lines is picked whole, `line: null`), `pages/MoneyDocuments/Invoices/InvoiceFinder.tsx`, over `GET /invoices/find`. A new screen using it adds its permission to `FIND_INVOICE_PERMISSIONS` on the server | `pages/MoneyDocuments/Invoices/InvoiceFinder.tsx` |
| Choose a product, customer or supplier on a form | `ProductPickerDialog` (`pages/Products/ProductPicker.tsx`), `CustomerPicker` (`pages/Customers/CustomerPicker.tsx`), `SupplierPicker` (`pages/Suppliers/SupplierPicker.tsx`): a searchable grid over the cached list; never a dropdown of master data. Built on `PickerDialog` / `PickerField` | `components/PickerDialog.tsx` |
| Load / save data | TanStack Query hooks | `pages/<Feature>/api.ts` |
| Live updates | automatic: one server-sent events stream for the whole app (`GET /events`, opened in AppLayout); each part kept live is a `LiveHandler` (its events, what to reload when the stream (re)opens or sends `resync`) added in `useLiveEvents` | `app/liveEvents.ts` |
| Live stock | automatic: read stock from `useProducts()` / `useProduct(id)`; it updates within a second of any change. Every product carries `stockAvailable` (what can be sold), `stockCommitted`, `stockInTransit` and `stockOnHand` (`[{ warehouseId, onHand }]`, warehouses holding some; `onHandIn(product, warehouseId)` in `pages/Products/types.ts`). A new product query must pass its response through `withLatestStock(List)` and use a `["products", "list", …]` or `["products", "detail", id]` key | `app/liveStock.ts`, `pages/Products/stock.ts` |
| Live lists | automatic: the documents (`useQuotations()`, `useInvoices()`, `useDeliveryNotes()`, `useInternalRequisitions()`, `usePurchaseOrders()`, `useGoodsReceivedNotes()`) and master data (`useCustomers()`, `useSuppliers()`, `useProducts()`) load every row once per session (documents: only their window, see above; master data in one request from `GET /<list>/sync`, as lean rows: `CustomerRow`, `SupplierRow`, `ProductRow`, never cost; a full record is `useCustomer(id)` etc.); changes by anyone reach the list (and an open record) within a second; a deleted quotation, customer, supplier or product leaves the list | `app/liveList.ts` (`liveList`, `mergeRows`), set up in `pages/<Feature>/live.ts` |
| Toast message | `toast.success("…")` / `toast.error("…")` from `sonner` | — |
| Profile menu (far right of top bar) | automatic; also holds the Mode picker (light/dark/system) | `app/layout/ProfileMenu.tsx` |
| Light/dark and the app's look | automatic for every page that uses theme tokens. The app is two parts, the sidebar and the page area (`AppLayout`, plain `--background`), split by one line; only the login page shows the scenes. Light and dark only, no colour themes or background pictures in the app | `app/theme.ts`, `index.css`, `app/layout/AppLayout.tsx` |

## How-to guides (skills)

Step-by-step recipes with copy-paste code live in `.claude/skills/`. Claude Code loads them automatically when relevant (or run `/new-page` etc.). Other agents: open the file before starting the task.

| Task | Guide |
|---|---|
| Add a page / route / sidebar link, tables, forms | `.claude/skills/new-page/SKILL.md` |
| Add or change a report | `.claude/skills/new-report/SKILL.md` |
| Buttons or search in the top bar | `.claude/skills/top-bar-actions/SKILL.md` |
| Load or save data (types.ts, api.ts with hooks) | `.claude/skills/add-feature-data/SKILL.md` |

Need a UI component not in `components/ui/`? Ask first, then `npx shadcn@latest add <name>` (answer **No** to "overwrite?").

## Conventions

- Named exports: `export function XPage()`. File name = component name.
- Styling: Tailwind classes and shadcn components only. No custom CSS files, no inline `style`. The palette inputs
  (`--tint-*`, `--brand-*`, `--app-bg`, `--card-shadow`) in `index.css` make the tokens; the login page's scene sets
  them for itself (`applyScene` in `app/theme.ts`). Raised cards use `shadow-card`.
- Colours: use theme tokens (`text-muted-foreground`, `bg-background`, `text-destructive`, …), not raw colours.
- Icons: `lucide-react`, named with the `Icon` suffix (`PlusIcon`).
- Strings: double quotes, no semicolons (matches existing code).
- Comments: only where the *why* is not obvious. A comment must help the next reader (a developer or an agent) change
  the code correctly. No counts or lists that go stale ("12 so far"), no history of the change, no restating what the
  code says. If unsure, leave it out. (Existing comments are to be reviewed by the owner; don't clean them up unasked.)
- TypeScript strict; no `any`, no `@ts-ignore`.
- **One structure and style everywhere.** When code can be written several ways, every page writes it the same way
  (the way below), so a developer who knows one page can read and debug any other. Depart from it only when the
  common way would cost performance or have another bad effect; then do it the proper way and say why in a comment.

### Page file layout (every page the same; `pages/Customers/CreateCustomerPage.tsx` is the reference)

A page file reads top to bottom in this order (blank lines: see "Blank lines" below):

1. **Imports.**
2. **Supporting plain functions**: formatting, parsing, converting (`splitPhones`, `toFormValues`, `toNewCustomer`).
   Each page keeps its own copy at the top, even when another page has the same one.
3. **Constants**: zod schema, option lists, long class strings (`glassCardClass`), so the JSX stays short.
4. **Types and interfaces**, including the props of every component in the file.
5. **The main function** (the exported page; a shared form such as `CustomerForm` follows the page that uses it).
   Inside it, in this order:
   1. plain variables from props (`const isEditing = customer !== undefined`);
   2. the app's own hooks (`useSettings`, `useFormat`, `useCan`, `useMe`);
   3. standard hooks (`useForm`, `useState`, `useMemo`, `useNavigate`);
   4. API hooks from the feature's `api.ts` (`useCreateCustomer`);
   5. values worked out from the hooks above (they can only come after them);
   6. the functions that do the page's work, named for what they do (`saveCustomer`, `removePart`);
   7. one single `return` with the whole page.
6. **Components that return extra UI**, after the main function: sections, fields, dialogs, confirmations.

Names say what a thing does, so the file reads without comments.

### Blank lines (every file the same; `pages/Suppliers/CreateSupplierPage.tsx` is the reference)

One empty line (no spaces on it) separates the major parts, so the eye finds them fast. Nothing else gets one.

- **Imports**: one block, no blank lines inside; one blank line after it.
- **Supporting functions**: a blank line between each one.
- **Constants**: one block. A long constant (an object or zod `schema` of more than 3 lines) stands apart with a blank
  line before and after; constants of 1 to 3 lines, including class strings wrapped onto a second line, sit together
  with no blank lines.
- **Types** (`type X = …`): one block, no blank lines between them.
- **Interfaces**: a blank line between each one.
- **Top-level functions and components** (the page, shared forms, sub-components, hooks and calls in `api.ts`): a
  blank line between each one.
- **Inside a function or component**:
  - the variables from props and every hook (app, standard and API hooks) are one block, no blank lines inside; in new
    code put every hook in that block, before any worked-out value;
  - then each worked-out value and each work function (`saveSupplier`, `removePart`) has a blank line before it; a
    `useMemo` or `useCallback` that works out a value from others counts as a worked-out value;
  - a blank line before the `return`.
- **Inside the `return` (JSX), inside a function's body, an object or a call**: no blank lines.

### `api.ts` (every feature the same; `pages/MoneyDocuments/Quotations/api.ts` is the reference)

- **Order:** first the plain API calls, then the hooks, each in this order: fetch (list, then one record) → create →
  update → delete → other actions (approve, reject, cancel, finalize, …) → helpers (dropdown lists, lookups, uploads).
  A file with several sections (Admin: users, roles, …) follows this order within each section.
- **One full `useMutation` per hook**, with its own `mutationFn`, `onSuccess` (invalidate, `toast.success`) and
  `onError` (`toast.error`), even when several hooks look alike. No shared mutation factories
  (`useXMutation(fn, "Saved", "save")`): repeated lines are fine, readability and debugging come first.
- **Caching:** other data many pages use (dropdown lists, settings, categories, accessories) sets a `staleTime` and a `gcTime` of about twice
  it, e.g. `staleTime: 30 * 60_000, gcTime: 60 * 60_000`. Never `staleTime` alone: without `gcTime` the cache is
  deleted 5 minutes after the last page using it closes. Single-record detail queries use the defaults.
- **Big lists are live**: the documents (quotations, invoices, delivery notes, internal requisitions, purchase orders,
  GRNs) and master data (customers, suppliers, products). Each loads once per session (`staleTime` and `gcTime:
  Infinity`) and the live stream keeps it up to date (`app/liveList.ts`: events → reload those rows by id → `mergeRows`;
  each feature's `live.ts` is a few lines of setup). A document list loads only its window and searches the rest on the
  server (Advanced search, see Infrastructure). Master data loads lean rows (`<Name>Row`, the fields in
  `<name>RowFields`, matching the server's row schema) through `loadSavedList` (`app/browserStore.ts`): the copy saved in
  the browser plus what changed since, or every row in one request; its query is a `queryOptions` (`customersQuery`)
  that `app/masterData.ts` starts at sign-in. Their mutations patch the list (`setQueryData` + merge, a full record cut
  down with `pick(record, <name>RowFields)`) and never invalidate it, which would download every row again; other
  features refresh only their open records (`["<key>", "detail"]`).

## Design system

The app is being redesigned **one page at a time**, as the user asks. `pages/Customers/CustomerPage.tsx` is the
reference for detail pages. Redesign only the page asked for; other pages keep the old look until their turn. When a new
pattern is settled (list, form, settings, dashboard), add it here and to the skills.

- **Theme tokens only.** Every colour comes from a token (`bg-card`, `text-primary`, `text-muted-foreground`,
  `bg-chart-1/15`, `text-status-confirmed`, …), so the page works in light and dark with no extra
  work. No `dark:` colour overrides on a page, no raw colours. Check a redesigned page in light and dark.
- **Palette:** `primary` is the brand colour (buttons, links, focus ring). `chart-1…5` (blue, teal, amber, rose,
  violet) keep their hue in light and dark: use them for icon chips and accents, so pages stay colourful. Status:
  `status-open` / `status-confirmed` / `status-done`, `destructive`.
- **Light and dark only.** The old colour themes were removed (2026-12-10). The app's background is a scene (picked in the profile menu, else the day's)
  (a tiny copy from `public/backgrounds/blur/`) under a wash of `--background`; only the sidebar shows it, the page area is
  plain `--background`, split from the sidebar by one line (no card).
- **Logo:** the sidebar shows `public/logo.webp` in light mode and `public/logo-dark.png` in dark mode. The dark logo is
  for the sidebar only.
- **Redesigned pages** (`AdminPage.tsx`, `CustomersPage.tsx`, `SuppliersPage.tsx`, `SalesOverviewPage.tsx` and `PurchaseOverviewPage.tsx` (their Show choice as tabs), `QuotationsPage.tsx`, `InvoicesPage.tsx` and `InternalRequisitionsPage.tsx`, `PurchaseOrdersPage.tsx`, `DeliveryNotesPage.tsx`, `GoodsReceivedNotesPage.tsx` (status tabs grouping the statuses, counted over the loaded window), and the detail pages `SupplierPage.tsx` and `CustomerPage.tsx`: label and value rows with Copy buttons, Edit as the black button, Delete in a ⋯ menu; the others keep the old look until their turn):
  only the search box stays in the top bar (clear over a faint scene band, solid once scrolled). The page starts with
  an `h1`, a one-line purpose and one `variant="strong"` button (black in light, white in dark) for its main action;
  filters sit above the table as frosted controls kept in the URL, applied with the grid's `rowFilter`. Every
  `DataGrid` and `PagedList` draws its table in a thin rounded frame with a tinted header row.
- **List pages put their title in the top bar** (first, after a back button if any; `<h1 className="mr-2 hidden
  text-2xl font-semibold tracking-tight sm:block">`, hidden on phones), not in the page body. See `CustomersPage.tsx`.
- **The top bar holds the page's actions.** On detail pages the back button (label hidden below
  `sm`, `aria-label` set) and the actions go in `<TopBarActions>`, not in the page body, all at the left end in this
  order: back, search, create / edit / delete, then any other options. At the right end only a document list's `ListWindowInfo` (how many of its rows are loaded), then the profile menu. On
  phones action buttons show only their icon (`<span className="hidden sm:inline">Edit</span>`). See the
  `top-bar-actions` skill. Redesigned create/edit forms are the exception: only the back button, the save button is at
  the bottom of the form (see Create/edit forms).
- **Buttons:** top-bar buttons are always `BackButton` / `TopBarButton` (`components/TopBarButton.tsx`): one
  `tone="main"` per page (a green tint, `positive` in `ui/button.tsx`), other actions the default soft tone (a wash of the theme colour), Delete, Cancel and
  Reject `tone="danger"` (a red wash). Buttons in the page body use `<Button>` as before. The `soft` and `positive` variants were added to `components/ui/button.tsx` on purpose; keep them when re-adding shadcn's button.
  Details in the `top-bar-actions` skill.
- **Detail page layout** (`CustomerPage.tsx`): `mx-auto max-w-6xl space-y-5`; a profile card (`Card` with
  `shadow-card`, a tinted gradient band with the record's code as a rectangular badge, the name and `StatusPill`s, then a row of `StatTile`s); then
  `grid gap-5 lg:grid-cols-3` with the main `DetailCard`s in `lg:col-span-2` and notes/record cards in the side column.
  Each `DetailCard` on a page gets its own icon and tone. Loading shows `DetailSkeleton`, errors `QueryError`.
- **Create/edit forms** (`CreateCustomerPage.tsx` is the reference; `CreateSupplierPage.tsx`, `CreateProductPage.tsx`
  follow it). The form is shared by the create and edit pages (`<X>Form`), and laid out like the quotation sheet:
  - Top bar: only `BackButton`. No Create / Save there.
  - `mx-auto max-w-4xl space-y-5`: the `h1` (with any one tick box of the record on its right, e.g. Commissioned),
    then the glass card, then one black button at the bottom right (`<Button variant="strong" className="h-10 px-4">`
    with `SaveIcon`): "Create <record>" on create, "Save changes" on edit, disabled while saving and, on edit,
    until something changed.
  - The glass card: a short blue gradient card behind it (`blueBackCardClass`, its top edge showing above), and the
    form on a translucent `Card` (`glassCardClass`: `bg-card/75`, `backdrop-blur-xl`, a deep soft shadow, a light
    inner edge) with a thin bright line along its top. Both class strings are constants at the top of the file.
  - Inside: `Part`s, each a small muted heading over its fields; the first row two `Part`s side by side, later ones
    under a thin line (`divided`), fields two or three per row. Labels are `FieldLabel` (small, muted, `<RequiredMark />`
    when required); inputs and selects carry `fillable` (`pages/MoneyDocuments/lineForm.ts`); placeholders are real
    examples; phone, email and number inputs set `inputMode`. A choice is a plain `Select`, never a custom switch.
  - Optional groups (tax numbers, notes, details…) stay hidden behind "Add more:" dashed pill buttons
    (`optionalParts`); each shown one has Remove, which clears its fields so nothing hidden is saved. On edit a group
    with values opens by itself.
  - No `FormSection`, no icon chips, no tinted section tones (the document forms with line tables still use
    `FormSection` until their redesign).
- **Loading:** one look everywhere. A page waiting as a whole (a form, a list, a scan page, a page's code) shows
  `<PageLoader />`; a detail page shows `DetailSkeleton`. Only a small part inside a page that is already showing (a
  dialog's list, one card, a select's placeholder) may say "Loading…" in muted text. Never a plain "Loading…" text in
  place of a whole page.
- **Cards:** raised cards use `shadow-card` (from the theme). Empty values show `<Empty />` (a `Field` does it for
  null, undefined, false and ""). Phones and emails are `tel:` / `mailto:` links in `text-primary`.
- **Responsive:** the app is used on desktop computers. The warehouse's Zebra TC21 is used only for the serial-number
  screens (scan pages, mobile-first); don't design other pages for phones. No horizontal page scroll; only tables may
  scroll sideways.

## Components: when to split

Small components are the React standard and cost almost nothing at runtime; the rules are about where they live.

- Make a component when a piece is **reused**, or when it **hides detail** the reader of the page doesn't need. Don't
  split a page just to make it shorter. Plain helpers (formatting, calculations) stay plain functions.
- A piece used by **one page** stays in that page's file (or its feature folder). A piece that is **generic** (not
  about one feature) and is used, or about to be used, by a **second page** moves to `src/components/`; ask the user
  first. Before writing a new one, check `components/` (`DetailCard`, `StatusPill`, `DataGrid`, …) and reuse it.
- One component per shared file, or a small family that belongs together (`DetailCard.tsx`). A file that exports
  components exports only components (types are fine); constants go in a `.ts` file (eslint `react-refresh`).
- Keep a page readable top to bottom: data and permissions first, then the JSX that says what is on screen.

## Performance (first priority)

- **Pages load on demand:** every page in `router.tsx` is a `lazy(…)` import, downloaded the first time it's opened
  and kept for the session. Never import a page directly into the router. A large library used by one feature (e.g.
  `@react-pdf/renderer`) is lazy-loaded inside that page too (see the PDF documents).
- **No new dependencies** without the user's approval.
- **Cheap visuals:** no `backdrop-filter`/blur (one exception the owner chose: the create/edit forms' glass card), no
  stacked heavy shadows, animate only `opacity`, `transform` and
  colours. Background images live in the fixed `--app-bg` layer, not on scrolling elements.
- **Data:** load only what the page shows, in parallel (TanStack Query); lists go through `DataGrid` (paginated), or
  `PagedList` when the server must search and page them (the overviews). Keep
  state as low in the tree as possible, so typing or opening a dialog doesn't re-render the whole page.

## Current pages

| URL | File |
|---|---|
| `/` | `pages/Dashboard/DashboardPage.tsx` (placeholder) |
| `/login` | `pages/Login/LoginPage.tsx` (sign in; outside the layout) |
| `/products` | `pages/Products/ProductsPage.tsx` (DataGrid over all products) |
| `/products/create` | `pages/Products/CreateProductPage.tsx` (form; also exports `ProductForm`) |
| `/products/:id` | `pages/Products/ProductPage.tsx` (detail card, edit/delete (refused while it holds stock, on hand or in transit: the dialog says to adjust it to 0 first); "Adjust stock" (`AdjustStockButton.tsx`, `PRODUCTS.ADJUST_STOCK`): a quantity for any product (stock is counted; a decrease only takes stock without a serial number, `SERIALS_NEEDED`), remove units in stock by serial for any product that has some (a unit scanned on a draft invoice, `pickedOn`, is greyed out), and for a serial product also add units by scanning, or register serials for stock counted without them; serial products also show `ProductUnits.tsx` (units in stock, what comes with each unit, edit with `PRODUCTS.EDIT`). A Stock section (on hand per warehouse, committed, available, in transit) and the stock movements (`PagedList` over `GET /stock/movements`, reloaded when the product's `stockVersion` changes). Stock isn't on the product form: it changes through GRNs, invoices, delivery notes and adjustments. `stockAvailable` is what can still be sold; finalizing an invoice commits stock and issuing its delivery note takes it out of the warehouse its verifier picked (`../GP-ERP-Server/docs/plans/warehouses.md` §3). Adjust stock asks the warehouse first, then shows its on hand and units) |
| `/products/:id/edit` | `pages/Products/EditProductPage.tsx` (edit form) |
| `/products/accessories` | `pages/Accessories/AccessoriesPage.tsx` (DataGrid, create/edit dialog `AccessoryDialog.tsx`, delete/restore; what can come in a box with its own serial. What comes with a product: the Units section on its page) |
| `/serial-items` | `pages/SerialItems/SerialItemsPage.tsx` (server-side search over serial, accessory serial and pallet, newest 50; status and warehouse (`?warehouse=`) filters, each unit's warehouse; `?productId=`; the stock check of serial products whose stock isn't their units) |
| `/serial-items/:id` | `pages/SerialItems/SerialItemPage.tsx` (one unit: product, status, warehouse, accessories, invoice and customer, history; Correct a typo with `SERIAL_ITEMS.EDIT`). Scanning, in `pages/SerialItems/scanning/`: `ScanInput.tsx` (Zebra TC21 DataWedge types like a keyboard; a scan ends on Enter, Tab, `;` or a pause after a fast burst), `UnitsEditor.tsx` (scans new units, then each unit's accessory serials, checked with the server) and `SerialScanner.tsx` (the scan box of the invoice, warranty invoice and repair scans: a serial the system doesn't know is added as a new unit only after a second identical scan, or "Add as typed") |
| `/products/categories` | `pages/Categories/CategoriesPage.tsx` (DataGrid, create/edit dialog, delete/restore) |
| `/customers` | `pages/Customers/CustomersPage.tsx` (DataGrid; search also finds city and district) |
| `/customers/create` | `pages/Customers/CreateCustomerPage.tsx` (form; also exports `CustomerForm`) |
| `/customers/:id` | `pages/Customers/CustomerPage.tsx` (detail; **the redesign reference**: back and edit/delete/restore in the top bar, profile card with stats, `DetailCard`s) |
| `/customers/:id/edit` | `pages/Customers/EditCustomerPage.tsx` (edit form) |
| `/suppliers` | `pages/Suppliers/SuppliersPage.tsx` (DataGrid) |
| `/suppliers/create` | `pages/Suppliers/CreateSupplierPage.tsx` (form; also exports `SupplierForm`) |
| `/suppliers/:id` | `pages/Suppliers/SupplierPage.tsx` (detail, edit/delete/restore) |
| `/suppliers/:id/edit` | `pages/Suppliers/EditSupplierPage.tsx` (edit form) |
| `/quotations` | `pages/MoneyDocuments/Quotations/QuotationsPage.tsx` (DataGrid; the list is live, `live.ts`) |
| `/quotations/create` | `pages/MoneyDocuments/Quotations/CreateQuotationPage.tsx` (the form laid out as the quotation sheet: the required details as ticked steps at the top, the optional ones (valid until, delivery location, terms, notes) added from "Add more", Create at the top and the bottom; also exports `QuotationForm`. A quotation is for a sale only: repairs and warranty claims have their own documents (After sales). Customer, sales manager (the date is set to today, not asked), delivery location, pre-order (required, checked on Create, when a line's quantity is more than its product's available stock: the error shows under the tick and focuses it), product lines (at least one) with discounts (added from `ProductPickerDialog` in `pages/Products/ProductPicker.tsx`: search, category filter, images, available stock with on hand per warehouse, committed and in transit under it), VAT preview, and at the end an "Expires" checkbox that shows "Valid until" (frontend only; unticked saves null)) |
| `/quotations/:id` | `pages/MoneyDocuments/Quotations/QuotationPage.tsx` (detail, lines; confirm payment/credit, undo, cancel, reopen; edit/delete/restore while active; the printed quotation from `QuotationDocument.tsx` (react-pdf, same layout as the old system's PDF), lazy-loaded) |
| `/quotations/:id/edit` | `pages/MoneyDocuments/Quotations/EditQuotationPage.tsx` (edit form; active quotations only) |
| `/invoices` | `pages/MoneyDocuments/Invoices/InvoicesPage.tsx` (sales invoices, and old service and warranty invoices imported from the old system, read only; DataGrid over the last 3 months and every older draft, Advanced search over every invoice; Create new only with `INVOICES.CREATE_DIRECT`; the list is live, `live.ts`) |
| `/invoices/create` | `pages/MoneyDocuments/Invoices/CreateInvoicePage.tsx` (`?quotationId=` from a confirmed quotation's Create invoice button, needs `INVOICES.CREATE`; without it, `INVOICES.CREATE_DIRECT`. Also exports `InvoiceForm`, sales only: the quotation's header read-only, payment method (required) and details, due date, notes, and the lines editable (at least one), with available stock and the quotation's price per line. Saves a draft) |
| `/invoices/:id` | `pages/MoneyDocuments/Invoices/InvoicePage.tsx` (detail; an imported old service or warranty invoice also shows its type, charge and the item it was about; invoice vs quotation price/cost/qty per line, each line's serials and warranty end; finalize (disabled until every unit of the serial-tracked lines is scanned; each line keeps the tracking type it was made with, `item.trackingType`), cancel, edit draft, "Scan serial numbers" (or "Add serial numbers", optional, when no line needs them); the tax invoice PDF from `InvoiceDocument.tsx` (react-pdf, the old system's layout, Times New Roman from `public/fonts/`, serials and warranty end under each line), lazy-loaded) |
| `/invoices/:id/serials` | `pages/MoneyDocuments/Invoices/InvoiceSerialsPage.tsx` (mobile-first, for the warehouse's TC21: scan a serial, accessory serial or pallet for every unit of the draft's serial-tracked lines, and optionally for the others; a serial not in the system is registered as a new unit after a second identical scan; each scan saved at once; take a wrong one off; `INVOICES.ADD_SERIALS`. The body is `InvoiceUnitsScanner.tsx`, shared with the warranty invoice's scan page) |
| `/invoices/:id/edit` | `pages/MoneyDocuments/Invoices/EditInvoicePage.tsx` (edit form; drafts only) |
| `/delivery-notes` | `pages/DeliveryNotes/DeliveryNotesPage.tsx` (DataGrid, live (`live.ts`); notes are made by "Finalize & create delivery note" on a sales or warranty invoice, so no Create button) |
| `/delivery-notes/:id` | `pages/DeliveryNotes/DeliveryNotePage.tsx` (detail and the invoice's products; on a draft: add/change the item verifier with the warehouse the goods leave from (suggested: where the units were scanned; refused when it doesn't have them in stock), then add the item issuer (a different user where the warehouse's `separateVerifierAndIssuer` says so), which issues it from that warehouse. Both lists come from Admin → Dropdowns. "Move goods to another warehouse" (`STOCK_TRANSFERS.CREATE`) opens a stock transfer of the invoice's committed stock) |
| `/sales-overview` | `pages/SalesOverview/SalesOverviewPage.tsx` (`SALES_OVERVIEW.VIEW`, first in Sales: every sales order (`SO26DEC01000001`, older ones `GPSO-…`, made with its quotation or direct invoice), newest first; `PagedList` over `GET /sales-orders`: the server searches any document number, customer, sales manager, cheque details, a day, a month or an amount; sort by order / quotation / invoice / delivery note date; show all / invoiced / with delivery note; branch (mine by default, `?branch=`). A table: order, customer, quotation, invoice, delivery note (links with the document's VIEW), invoiced date, amount (invoice total, else the quotation's, greyed), the steps as columns and the stage in words. Refreshed by the quotation, invoice and delivery note events, `live.ts`) |
| `/sales-overview/:id` | `pages/SalesOverview/SalesOrderPage.tsx` (one order: profile, the full `LifecycleBar` with dates and people, quotation, invoice (and cancelled earlier ones), delivery note, products, customer and payment. Read only. Payment proof documents aren't built yet) |
| `/internal-requisitions` | `pages/InternalRequisitions/InternalRequisitionsPage.tsx` (DataGrid, live (`live.ts`); sidebar section Procurement) |
| `/internal-requisitions/create` | `pages/InternalRequisitions/CreateInternalRequisitionPage.tsx` (form; also exports `InternalRequisitionForm`: supplier, ETA, international, product lines from `ProductPickerDialog` (`pages/Products/ProductPicker.tsx`) with order qty and the product's available stock) |
| `/internal-requisitions/:id` | `pages/InternalRequisitions/InternalRequisitionPage.tsx` (detail, lines, approval history; a local IR's "Approve & create purchase order" (or "Create purchase order" once approved without one) opens the PO form, an international one has Approve; reject (with reason), cancel (with reason; cancels its PO too), edit while pending or rejected ("Edit & resubmit"); its purchase order; the printed IR from `InternalRequisitionDocument.tsx` (react-pdf, the old system's layout), lazy-loaded, any status) |
| `/internal-requisitions/:id/edit` | `pages/InternalRequisitions/EditInternalRequisitionPage.tsx` (edit form; pending and rejected only) |
| `/purchase-orders` | `pages/MoneyDocuments/PurchaseOrders/PurchaseOrdersPage.tsx` (DataGrid, live (`live.ts`); no Create button: a PO is made from a local IR) |
| `/purchase-orders/create` | `pages/MoneyDocuments/PurchaseOrders/CreatePurchaseOrderPage.tsx` (`?internalRequisitionId=`; saving a pending IR's PO approves the IR too, needs `INTERNAL_REQUISITIONS.APPROVE`. Also exports `PurchaseOrderForm`: supplier, date (today by default), comments (printed), remarks, the IR's lines with qty, unit price and discount; lines can be removed and added back, not others added; VAT preview) |
| `/purchase-orders/:id` | `pages/MoneyDocuments/PurchaseOrders/PurchaseOrderPage.tsx` (detail, lines, totals, approval history; approve, reject, cancel (cancels the IR too), edit while pending or rejected; the printed PO from `PurchaseOrderDocument.tsx` once approved, lazy-loaded) |
| `/purchase-orders/:id/edit` | `pages/MoneyDocuments/PurchaseOrders/EditPurchaseOrderPage.tsx` (edit form; pending and rejected only) |
| `/goods-received-notes` | `pages/GoodsReceivedNotes/GoodsReceivedNotesPage.tsx` (DataGrid, live (`live.ts`); no Create button: goods are received against an approved PO or an approved international IR, whose page has "Record delivery" with its action buttons and shows the order's receipt, `OrderReceiptSection.tsx`: ordered / received / outstanding per line and its GRN) |
| `/goods-received-notes/create` | `pages/GoodsReceivedNotes/CreateGoodsReceivedNotePage.tsx` (`?internalRequisitionId=`; records a delivery: the first makes the order's GRN, later ones are added to it. Date (today by default), supplier invoice no., remarks, one line per order line with received now (0…outstanding) and remarks. Every product goes into stock on save; serial numbers are optional, added on the GRN at any time or when the units are sold) |
| `/goods-received-notes/:id` | `pages/GoodsReceivedNotes/GoodsReceivedNotePage.tsx` (detail: every order line with received / outstanding and serials entered, the deliveries; Record delivery, Add serial numbers (optional; status "Finalized without S/Ns" when everything arrived but some serials weren't added); no approval, edit or cancel; the printed GRN from `GoodsReceivedNoteDocument.tsx`, lazy-loaded) |
| `/goods-received-notes/:id/serials` | `pages/GoodsReceivedNotes/GoodsReceivedNoteSerialsPage.tsx` (mobile-first, for the TC21: pick a serial line, scan each unit and its accessories with `UnitsEditor`, save; the goods are already in stock, this records their serials; `GOODS_RECEIVED_NOTES.ADD_SERIALS`) |
| `/purchase-overview` | `pages/PurchaseOverview/PurchaseOverviewPage.tsx` (`PURCHASE_OVERVIEW.VIEW`, first in Procurement: every internal requisition with its purchase order and GRN, newest first; `PagedList` over `GET /procurement-orders`: searches any number, supplier, supplier invoice no., a day, a month or a PO total; sort by requisition / PO date / last received; show all / with PO / goods received; branch (mine by default, `?branch=`). Refreshed by the IR, PO and GRN events, `live.ts`) |
| `/stock-transfers` | `pages/StockTransfers/StockTransfersPage.tsx` (`STOCK_TRANSFERS.VIEW`, sidebar section Warehouse with Delivery notes and Serial numbers; DataGrid over the window, Advanced search, branch filter, live (`live.ts`)) |
| `/stock-transfers/create` | `pages/StockTransfers/CreateStockTransferPage.tsx` (also exports `StockTransferForm`: from and to warehouse, remarks, product lines with free stock in the source. `?invoiceId=` (from a draft delivery note) makes the lines that invoice's products, moving its committed stock. Saving reserves the goods in the source) |
| `/stock-transfers/:id` | `pages/StockTransfers/StockTransferPage.tsx` (detail: `LifecycleBar` worded from the status, lines with quantity / sent / in transit / received and their serials, shipments and receipts, approval history; Edit (pending, rejected), Cancel, Approve, Reject, Send a shipment, Receive; the PDF from `StockTransferDocument.tsx`, lazy-loaded) |
| `/stock-transfers/:id/edit` | `pages/StockTransfers/EditStockTransferPage.tsx` (pending and rejected only; saving a rejected one resubmits it) |
| `/stock-transfers/:id/send`, `/:id/receive` | `pages/StockTransfers/StockTransferShipmentPage.tsx` (exports `TransferBatchForm`) and `StockTransferReceiptPage.tsx` (mobile-first, TC21: a count per line (transfers move quantities, not serial numbers), confirm, then saved as one shipment / receipt; `STOCK_TRANSFERS.SEND` / `.RECEIVE`) |
| `/repair-received-notes` | `pages/RepairReceivedNotes/RepairReceivedNotesPage.tsx` (`REPAIR_RECEIVED_NOTES.VIEW`, sidebar section After sales; DataGrid over the window, Advanced search, branch filter, live (`live.ts`)) |
| `/repair-received-notes/create`, `/:id/edit` | `pages/RepairReceivedNotes/CreateRepairReceivedNotePage.tsx` (exports `RepairReceivedNoteForm`: Find the purchase (`InvoiceLookup`, which fills the customer, the invoice and the item with its serial and warranty; one invoice per note), customer (GP picked, or non-GP typed), received at and by (a technician, Admin → Dropdowns), initial observations, items (GP product or typed model and category, serial, accessories), and "Brought in by" (GP items: someone other than the customer, e.g. a dealer's end user; name required). The customer is the buyer: the server refuses an invoice that isn't finalized or is another customer's, and a unit not sold to this customer on this invoice) and `EditRepairReceivedNotePage.tsx` (received only) |
| `/repair-received-notes/:id` | `pages/RepairReceivedNotes/RepairReceivedNotePage.tsx` (detail: the whole job's `LifecycleBar` (`jobLifecycle` in `types.ts`, shared with the repair page), items with serial and warranty, customer and invoice, its repair, the job's history (`JobHistoryCard.tsx`, also on the repair page); Edit, Confirm Repair (`REPAIR_RECEIVED_NOTES.CONFIRM`), Create repair (`REPAIRS.CREATE`, once confirmed), Cancel job / Reopen job (reason; `.CANCEL` / `.REOPEN`; a job whose repair is completed also needs `.CANCEL_COMPLETED`); the PDF from `RepairReceivedNoteDocument.tsx`, the old RRN layout, lazy-loaded) |
| `/repairs` | `pages/Repairs/RepairsPage.tsx` (`REPAIRS.VIEW`, sidebar section After sales; DataGrid over the window, Advanced search, branch filter, live (`live.ts`); no Create button: a repair is made from its confirmed RRN) |
| `/repairs/create`, `/:id/edit` | `pages/Repairs/CreateRepairPage.tsx` (`?repairReceivedNoteId=`; exports `RepairForm`: report date (today), technician (Admin → Dropdowns, the RRN's technicians), error description, types of repair (chips from the old per-item lists, `repairTypeOptions` in `types.ts`, or typed), service charge (without VAT; 0 on a non-GP item needs `REPAIRS.NO_CHARGE`), spare parts from `ProductPickerDialog` each with its warehouse (`WarehouseSelect`, Replacement by default) and free stock there. Saving holds the parts) and `EditRepairPage.tsx` (in progress only) |
| `/repairs/:id` | `pages/Repairs/RepairPage.tsx` (detail: the job's `LifecycleBar` and history, parts with their warehouse and scanned units; while in progress a `SerialScanner` scans each serial-tracked part's units (any other part's optionally) and a wrong one is taken off; Edit, Complete (`REPAIRS.COMPLETE`, disabled until the service charge is entered and every unit scanned), Reopen repair (`REPAIRS.REOPEN`, reason), Cancel job / Reopen job (the RRN's; both hidden while it has a draft or finalized invoice), Create invoice (`REPAIR_INVOICES.CREATE`, once completed), its invoices; the repair report PDF from `RepairDocument.tsx`, the old `repairPDF.js` layout, lazy-loaded) |
| `/repair-invoices` | `pages/MoneyDocuments/RepairInvoices/RepairInvoicesPage.tsx` (`REPAIR_INVOICES.VIEW`, sidebar section After sales; DataGrid over the window, Advanced search, branch filter, live (`live.ts`, the `repairInvoice` event); no Create button: a repair invoice is made from its completed repair. Not in `/invoices`, which leaves repair invoices out) |
| `/repair-invoices/create`, `/:id/edit` | `pages/MoneyDocuments/RepairInvoices/CreateRepairInvoicePage.tsx` (`?repairId=`; exports `RepairInvoiceForm`: customer (the GP note's customer; a non-GP note's typed name and phone shown to pick or create one), payment method (required), details, due date, notes, a price per spare part (its product's by default, 0 under warranty) and the service charge (the repair's; both locked, and not sent, without `REPAIR_INVOICES.CHANGE_PRICES`), VAT preview with `lineAmounts`; no discounts. Saves a draft) and `EditRepairInvoicePage.tsx` (drafts only) |
| `/repair-invoices/:id` | `pages/MoneyDocuments/RepairInvoices/RepairInvoicePage.tsx` (detail: charges with the server's totals, the parts' serials and warranty end, its repair and note; Edit (drafts), Confirm payment / Confirm credit (`.CONFIRM_PAYMENT` / `.CONFIRM_CREDIT`; the one the payment method doesn't allow is disabled, saying why), Undo confirmation (`.UNDO_CONFIRMATION`, back to draft), Finalize (`.FINALIZE`, once confirmed: the job becomes issued), Cancel (`.CANCEL`, reason; a finalized one's repair goes back to completed); the PDF from `RepairInvoiceDocument.tsx`, the tax invoice's layout, DRAFT INVOICE on a draft (the customer's price), lazy-loaded) |
| `/troubleshoots` | `pages/Troubleshoots/TroubleshootsPage.tsx` (`TROUBLESHOOTS.VIEW`, sidebar section After sales: warranty claims for faulty inverters; DataGrid over the window, Advanced search, branch filter, live (`live.ts`, the `troubleshoot` event)) |
| `/troubleshoots/create`, `/:id/edit` | `pages/Troubleshoots/CreateTroubleshootPage.tsx` (exports `TroubleshootForm`: the old `troubleShootForm.js` sections. Find the purchase (`InvoiceLookup`: customer, invoice, product and serial), customer (GP picked, or non-GP typed with the email the replacement email goes to), faulty unit, installation, failure (error code typed or picked from `knownErrorCodes` in `types.ts`, LEDs, display, grid, AC and PV voltages), battery and faulty cells, on-site technician and end user, up to 5 installer comments. A check nobody made is saved as null, not "no") and `EditTroubleshootPage.tsx` (until the email is sent, and not while it has a warranty invoice) |
| `/troubleshoots/:id` | `pages/Troubleshoots/TroubleshootPage.tsx` (detail: `LifecycleBar` (`claimLifecycle` in `types.ts`), the report, customer, last email sent, history; Edit, Delete (in progress only), Cancel (reason), Confirm Replacement (optional manufacturer's reference), Send email (optional, any time from Confirm Replacement on, once; Send email again needs `TROUBLESHOOTS.RESEND_EMAIL`), Set fee (without VAT, or none), WhatsApp message (`whatsAppMessage`, edited then copied); the TS form PDF (`TroubleshootDocument.tsx`) and, once confirmed, the manufacturer's Warranty Replacement PDF (`WarrantyReplacementDocument.tsx`), both printed over the blank forms' pictures in `public/after-sales/`, lazy-loaded. The status rules mirror the server's in `allows`) |
| `/troubleshoots/:id/email` | `pages/Troubleshoots/TroubleshootEmailPage.tsx` (`TROUBLESHOOTS.SEND_EMAIL`: the replacement email from `GET /troubleshoots/:id/email` (to, CC from Admin → Company settings' after-sales list and the sales manager, subject, body), changed and sent with the acceptance letter; says so plainly when the server has no mail settings) |
| `/warranty-invoices` | `pages/MoneyDocuments/WarrantyInvoices/WarrantyInvoicesPage.tsx` (`WARRANTY_INVOICES.VIEW`, sidebar section After sales; DataGrid over the window, Advanced search, branch filter, live (`live.ts`, the `warrantyInvoice` event); no Create button: made from its troubleshoot once the replacement is confirmed, emailed or not. Not in `/invoices`) |
| `/warranty-invoices/create`, `/:id/edit` | `pages/MoneyDocuments/WarrantyInvoices/CreateWarrantyInvoicePage.tsx` (`?troubleshootId=`, the claim's "Create warranty invoice"; exports `WarrantyInvoiceForm`: the claim, customer (a GP claim's own; non-GP picked), the replacement products at 0.00 each with the new unit's warranty (D24: rest of the original, a new full one, another period, none; nothing picked at first; each choice shows its end date or why it can't be had, helpers in `types.ts` mirroring the server's `lineWarranty`), fee with an "Add VAT" tick (preview; both locked without `WARRANTY_INVOICES.CHANGE_FEE`), payment, the two ticks (faulty unit, signed letter). An edit sends lines and fee only when changed, so the server doesn't reprice them) and `EditWarrantyInvoicePage.tsx` (drafts only) |
| `/warranty-invoices/:id` | `pages/MoneyDocuments/WarrantyInvoices/WarrantyInvoicePage.tsx` (detail: the replacement lines with warranty and scanned units, the fee and the server's totals, the claim, its delivery note; Edit, Scan replacement units, Confirm payment / credit (only with a fee), Undo confirmation, Finalize (a 0.00 one from its draft; every unit scanned), Cancel / Reverse issue (a finalized one, also needs `WARRANTY_INVOICES.REVERSE_ISSUE`: the unit back into stock, the claim back to waiting for its invoice); the PDF from `WarrantyInvoiceDocument.tsx`, the tax invoice's layout, lazy-loaded) |
| `/warranty-invoices/:id/serials` | `pages/MoneyDocuments/WarrantyInvoices/WarrantyInvoiceSerialsPage.tsx` (mobile-first, TC21: scan the replacement units, as the sales invoice's scan page; `WARRANTY_INVOICES.ADD_SERIALS`) |
| `/purchase-overview/:id` | `pages/PurchaseOverview/ProcurementOrderPage.tsx` (one order, by the IR's id: the full `LifecycleBar`, requisition, purchase order, goods received with every delivery, lines with ordered / received, approvals. Read only) |
| `/reports` | `pages/Reports/ReportPage.tsx` (placeholder) |
| `/admin` | `pages/Admin/AdminPage.tsx` (each card with its own VIEW: users (`USERS.VIEW`, each with a role and a branch), roles with their managing role (`ROLES.VIEW`), branches (`BranchesCard`, `BRANCHES.VIEW`: create, rename, delete one nobody belongs to and no document was made at, restore; the server gives the code), warehouses (`WarehousesCard`, `WAREHOUSES.VIEW`: create, edit (name, and "Delivery notes need two people": the issuer can't be the verifier; on by default, off for a small warehouse one person runs), delete, restore; Main and Replacement from the server; one holding stock can't be deleted), company settings incl. VAT and the after-sales email copies (`SETTINGS.VIEW`), dropdowns (`DropdownsCard`, `DROPDOWNS.VIEW`), which screens need approval (`ApprovalsCard`, `APPROVALS.VIEW`); create dialogs; Edit only on the users and roles the user manages) |
| `/admin?section=product-sync` | `pages/ProductSync/ProductSyncCard.tsx` (`ProductSyncCard`, the Admin page's Product sync section, `PRODUCT_SYNC.VIEW`: product changes found in Contentful, one card per change with its field changes and warnings; Pending / History tabs (`?tab=`), SKU search in the top bar (`?sku=`, as the Admin search `?q=` covers the other sections); Check now (`.CHECK`), Sync and Sync all (`.SYNC`). The product page links here as "History from Contentful". Plan: `../GP-ERP-Server/docs/screens/product-sync.md`) |
| `/admin/users/:id/edit` | `pages/Admin/EditUserPage.tsx` (edit user form; own account: name, email and password only) |
| `/admin/roles/:id/edit` | `pages/Admin/EditRolePage.tsx` (edit role, its managing role (Super Admin only) and permissions (only those the user may give); read-only for the system role and roles outside the user's branch) |
| any other URL | `NotFoundPage` from `components/StatusView.tsx` |

Backend: `GP-ERP-Server` (API docs at http://localhost:3000/docs). Set `VITE_API_URL=http://localhost:3000/api/v1` in `.env`.

## Porting from the old system

Old system: `C:UsersmadhaDocumentsDevelopment-22-10-2026` (`GP-System-Client`, `Gunda-Power-System-Backend`). Each ported
feature has a plan in `../GP-ERP-Server/docs/plans/` covering both repos; read it first. Procurement (`supply.md`) is under the sidebar
section Procurement: internal requisitions, purchase orders and GRNs are built (with their PDFs).

## Not built yet

**Done: branches, warehouses, stock transfers and the new document numbers** (2026-12-05), from
`../GP-ERP-Server/docs/plans/warehouses.md` (both repos): its §2 holds the owner's decisions and §8 the work log.
Anything about stock, branches or numbering follows that plan.

**After sales is built up to issuing a warranty replacement** (the plan's steps 1 to 10), with its guards (step 12, D27: permission keys a screen checks with `can(…)` to lock a field or hide a button, the server refusing too: `REPAIRS.NO_CHARGE`, `REPAIR_INVOICES.CHANGE_PRICES`, `WARRANTY_INVOICES.CHANGE_FEE`, `REPAIR_RECEIVED_NOTES.CANCEL_COMPLETED`, `WARRANTY_INVOICES.REVERSE_ISSUE`, `TROUBLESHOOTS.RESEND_EMAIL`): repair received notes, repairs,
repair invoices, troubleshoots (warranty claims) and their warranty invoices (sidebar section After sales). A claim's or
repair's invoice has its own page; `/invoices/:id` sends a link that knows only an invoice's id there (the server answers
409 `WARRANTY_INVOICE` / `REPAIR_INVOICE`), and a delivery note links its invoice by `invoice.warrantyClaimId`. The note is the head
of its repair job (plan D20): its status follows the repair (`repairCreated`, `repairCompleted`) and its invoice
(`issued` once finalized, D22), and Cancel / Reopen (`REPAIR_RECEIVED_NOTES.CANCEL` / `.REOPEN`) act on the whole job
(not once issued, nor while the repair has a draft invoice). They are planned in `../GP-ERP-Server/docs/plans/after-sales.md`
(repairs and warranty replacements). Sales quotations and invoices are sales only (its step 11): the invoice's type,
charge and references (`InvoiceType`, `fieldsOfType` in `pages/MoneyDocuments/Invoices/types.ts`) are only for repair and warranty
claims' invoices and imported old ones. Serial numbers are built (`../GP-ERP-Server/docs/plans/serial-numbers.md`, its §C: stock is counted, serials are optional at the GRN and recorded at sale; the old data import is still to come). Delivery notes exist up to issuing, with their PDF (customer and warehouse copy, `DeliveryNoteDocument.tsx`); "Delivered", dispatch date and delivery method aren't built yet (the PDF prints them empty).

No tests, no role delete (the API has none), no user deactivate button (set Status to Inactive on the edit page). Permissions are defined in the backend code, not created from the UI. Create pages are always `/<feature>/create`.

The system role (Super Admin, `Role.isSystem`, `useMe().data.isSuperAdmin`): one role, one user, at the top. The server gives it every permission, and nobody can change it or give it to a user. Every other role has a managing role (`parentRoleId`); an admin manages the roles below their own role and the users in them (`canManage` on each role and user from the API), can give only permissions their own role has, and never Settings, Dropdowns, Approvals or Branches (`superAdminOnly` from `GET /permissions`; only the Super Admin gives those). Every user belongs to one branch (`useMe().data.branch`, shown in the profile menu; picked on the user forms from `useBranches()` in `pages/Admin/api.ts`, which any user may read). Every document (quotation, invoice, delivery note, IR, PO, GRN, and the sales and procurement orders) carries `branchId`, set by the server from its creator; its detail page shows the name with `useBranchName(branchId)` (`pages/Admin/api.ts`). Everyone can change their own name, email and password, not their own role, branch or status. The Admin link shows with any of `adminPermissions` (`app/layout/navigation.ts`); each card needs its own VIEW. The server's errors (`SYSTEM_ROLE`, `OUTSIDE_BRANCH`, `NOT_GRANTABLE`, `PARENT_CHANGE`, `OWN_ACCOUNT`, `SUPER_ADMIN_USER`) reach the user as toasts with its message.
