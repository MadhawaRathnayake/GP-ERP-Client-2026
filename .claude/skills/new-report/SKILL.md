---
name: new-report
description: Use when adding or changing a report or summary in GP ERP (e.g. "add a sales report", "add a stock summary"). Reports live under src/pages/Reports, are linked in the sidebar's Analytics section, and export to PDF and Excel.
---

# Add a report or a summary

The full plan, both repos: `../GP-ERP-Server/docs/plans/reports.md`. Read it first. Follow the `frontend-code` skill.

## The rule: simple

- A report is a screen made live from the database. **The server gives correct data; the page shows it.** No cache,
  nothing stored, no calculation of amounts in the browser (totals are the server's, shown with `format.money`).
- A report is a few small plain files. No report engine, registry, generic filters, shared report component or wrapper.
  Two similar reports each keep their own short code.
- Do not edit any other feature's files. A report touches only its own folder plus one route, one sidebar line and its
  permission key.

## Sections

Sidebar → Analytics: **Reports** (tables, PDF + Excel), **Summaries** (charts with tables), **AI reports** (later).
Each is a group in `appPages` (`src/app/layout/navigation.ts`) with `permission: "REPORTS.VIEW"` and its reports in
`children`. A group shows with `REPORTS.VIEW`; each child needs its own key.

## Steps

1. **Keys.** The server adds `<NAME>_REPORT: { VIEW }` (or `<NAME>_SUMMARY`) to its `permissions.ts`. If it isn't
   there, stop and say so. Then add it to `PermissionKey` in `src/app/auth.ts`.
2. **Folder** `src/pages/Reports/<Name>Report/`:
   - `types.ts`: the response (`rows`, `totals`), matching the server's schema.
   - `api.ts`: one `use<Name>Report(filters)` with `useQuery`, key `["<name>-report", filters]`, on `GET /<name>-report`.
   - `<Name>ReportPage.tsx`: title and export buttons in the top bar; filters above the table in the URL with sensible
     defaults (this month, `useBranchFilter()`); `StatTile`s for the totals; `DataGrid` for the rows; `PageLoader`
     while loading, `QueryError` on failure.
   - `<Name>ReportDocument.tsx`: the PDF, shown with `PdfButtons` (loaded on click).
   - Excel: a small function in the page that loads `exceljs` with `import("exceljs")` on click, writes a bold frozen
     header and the rows (amounts as numbers, format `#,##0.00`), and downloads `<name>-report-<from>-<to>.xlsx`.
3. **Route** in `src/router.tsx`: a `lazy(…)` import and `reports/<name>` inside `<RequirePermission permission="<NAME>_REPORT.VIEW">`.
4. **Sidebar:** one line in the group's `children`, with the same `permission`.

A summary is the same, in `src/pages/Reports/<Name>Summary/`, with charts above its tables. The chart library is
loaded only on summary pages.

New dependencies (`exceljs`, a chart library) need the owner's approval before they are first added.

## Done when

`npm run build` and `npm run lint` pass; the report opens from the sidebar only with its key; it looks right in light
and dark; the PDF and Excel totals match the screen.
