---
name: new-report
description: Use when adding or changing a report or summary in GP ERP (e.g. "add a sales report", "add a stock summary"). Reports live under src/pages/Reports, are linked in the sidebar's Analytics section, and export to PDF and Excel.
---

**Comments: almost none.** Plain names make the code read by itself. No comment on top of a function, type or file
that restates it; only a *why* the code can't say (a limit's reason, a surprising default).

# Add a report or a summary

The full plan, both repos: `../GP-ERP-Server/docs/plans/reports.md`. Read it first. Follow the `frontend-code` skill.

**Reference report: the Invoice report.** Client `src/pages/Reports/InvoiceReport/`, server
`../GP-ERP-Server/src/modules/reports/invoice-report/`. Copy its shape for the next report.

## The rule: simple

- A report is a screen made live from the database. **The server gives correct data; the page shows it.** No cache,
  nothing stored, no calculation of amounts in the browser (totals are the server's, shown with `format.money`).
- Every report is limited: a date range and a row limit, refused by the server past them.
- **Screen, PDF, Excel:** the screen shows a few chosen columns; the PDF is the report exactly as on screen (same
  filters line, totals, columns and rows, formatted with the page's `useFormat()`), built in the browser
  (`PdfButtons`); the Excel holds every detail, built on the server with ExcelJS (approved 2026-12-21) at
  `GET /<name>-report/excel`. Formatting will improve over time.
- A report is a few small plain files. No report engine, registry or wrapper. The only shared pieces (owner-approved)
  live in `src/pages/Reports/`: `ReportFilters.tsx` (`glass`, `AdvancedFiltersButton`, `SharedAdvancedFilters`: month
  shortcut, customer, sales person, payment method, amount range, Clear), `reportFilterParams.ts`
  (`useAdvancedFilters(extraNames)`, `useSharedFilterWords`) and `ReportTotals.tsx`. A report's own filters stay in its page.
- **Filters:** basic filters first (period, branch, type), then "Advanced filters" as plain muted text with a down
  chevron (darker on hover, the chevron turns up when open; not a button box), then "Clear (n)" in a fixed place after it
  (hidden, still holding its place, while nothing is set). The row starts open when one is set. **Apply:** the page loads with the URL's filters; after that, changes wait for the black Apply button
  (`variant="strong"`, after the basic filters; disabled until a filter changes), so quick changes send no requests.
  Export Excel and the PDF are off while a change isn't applied (see `InvoiceReportPage.tsx`: `applied`, `pending`). **The layout never
  moves:** every filter control has a fixed width (`w-44`, `w-60`, …, never `w-auto`), so a chosen value can't push
  others to the next line. Every filter is in the URL and goes to the screen, PDF filters line (in plain
  words) and Excel (same zod query). Amount filters are compared by the server on stored columns.
- **Totals:** `ReportTotals` (see `QuotationReportPage.tsx`): glass cards, each with a coloured pill behind it showing
  past its left edge, a muted title and the full value on one line (each card as wide as its value: nothing overflows
  or is cut off). Every total has a `pill` colour by **meaning**, solid (no opacity shades), the same in every report:
  count of documents or lines `bg-chart-1` (blue) · money total / value `bg-status-confirmed` (green) · quantity
  `bg-chart-2` (teal) · discount `bg-chart-3` (amber) · VAT `bg-chart-5` (violet) · sub total `bg-status-done` · open /
  active `bg-status-open` · confirmed `bg-status-confirmed` · done / invoiced `bg-status-done` · cancelled
  `bg-destructive` · cancelled by the system `bg-chart-3`.
- Do not edit any other feature's files. A report touches only its own folder plus one route, one sidebar line and its
  permission key.

## Sections

Sidebar → Analytics: **Reports** (tables, PDF + Excel), **Summaries** (charts with tables), **AI reports** (later).
Each is a group in `appPages` (`src/app/layout/navigation.ts`) with `permission: "REPORTS.VIEW"` and its reports in
`children`. A group shows with `REPORTS.VIEW`; each child needs its own key.

Every report (screen, PDF, Excel) lists the latest first, by finalized date then id, sorted by the server; never by
the document number as text.

## Steps

1. **Keys.** The server adds `<NAME>_REPORT: { VIEW }` (or `<NAME>_SUMMARY`) to its `permissions.ts`. If it isn't
   there, stop and say so. Then add it to `PermissionKey` in `src/app/auth.ts`.
2. **Folder** `src/pages/Reports/<Name>Report/`:
   - `types.ts`: the response (`rows`, `totals`), matching the server's schema.
   - `api.ts`: one `use<Name>Report(filters)` with `useQuery`, key `["<name>-report", filters]`, on `GET /<name>-report`.
   - `<Name>ReportPage.tsx`: title and export buttons in the top bar; filters above the table in the URL with sensible
     defaults (this month, all branches: no `?branch` = all, see `InvoiceReportPage.tsx`); `ReportTotals` for the totals; `DataGrid` for the rows (`defaultPageSize={100}`: every report shows 100 lines a page); `PageLoader`
     while loading, `QueryError` on failure.
   - A refused request (400: period too long, too many rows) shows the server's message in a plain card
     (see `InvoiceReportPage.tsx`), never a bare red line.
   - `<Name>ReportDocument.tsx`: the PDF, shown with `PdfButtons` (loaded on click).
     Past `MAX_PDF_ROWS = 2_000` rows (about 50 pages), pass `disabledReason` to `PdfButtons` (see `InvoiceReportPage.tsx`).
     Every report PDF starts with `<ReportPdfHeader title details />` (`pages/Reports/ReportPdfHeader.tsx`), listing every applied filter in plain words (advanced ones only when set; `useSharedFilterDetails`), the row count and when it was generated.
   - Excel: downloaded from the server's `GET /<name>-report/excel` (same filters and limits) with `http.get(…,
     { responseType: "blob" })` in `api.ts`, a toast on error. The server builds it with ExcelJS: every detail, bold
     frozen header, column widths, amounts as numbers with format `#,##0.00`, a totals row with the database's sums,
     file name (Excel and PDF alike) from `reportFileName` (the report, its basic filters, and "Custom search" at the end when any advanced filter is set, e.g. `Invoice report 2026-12-01 to 2026-12-31 All branches All types Custom search.xlsx`). No Excel library in the client.
3. **Route** in `src/router.tsx`: a `lazy(…)` import and `reports/<name>` inside `<RequirePermission permission="<NAME>_REPORT.VIEW">`.
4. **Sidebar:** one line in the group's `children`, with the same `permission`.

A summary is the same, in `src/pages/Reports/<Name>Summary/`, with charts above its tables. The chart library is
loaded only on summary pages.

Summaries (reference: `SalesSummary/`):
- Charts use shadcn's chart (`components/ui/chart.tsx`, recharts, approved 2026-12-22): `ChartContainer` with a
  `ChartConfig` whose colours are theme tokens (`var(--chart-1)` … `var(--chart-5)`), so light and dark work.
- On screen, charts and tables sit in glass cards (like `ReportTotals`); the PDF is flat: no shadows, gradients or
  images, bars drawn with plain `View`s, built-in Helvetica, selectable text.
- Every number comes from the server; the page only formats it. A summary has no Excel unless asked for.

**Every new library needs the owner's explicit approval** before it is added (an Excel library, a chart library,
anything). Ask first and wait.

## Done when

`npm run build` and `npm run lint` pass; the report opens from the sidebar only with its key; it looks right in light
and dark; the PDF and Excel totals match the screen.
