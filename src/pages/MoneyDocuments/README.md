# Money documents

Every document that carries amounts lives here: `Quotations/`, `Invoices/` (sales), `RepairInvoices/`,
`WarrantyInvoices/` and `PurchaseOrders/`. The files at the top of this folder are the one place their amounts are
worked out and laid out. A document never calculates or formats amounts on its own: a bug or a rule change is fixed
here once, and every document gets it.

The rules (discount before VAT, how VAT is rounded and shared out to the lines, which VAT rate a line gets) are the
server's: `GP-ERP-Server/docs/decisions/document-amounts.md`. The server saves its own figures; everything a form
works out is a preview.

| File | What it is |
|---|---|
| `documentAmounts.ts` | The calculation, an exact copy of the server's `#money/documentAmounts.ts`. Never edit it here alone: change the server's, copy it here, and run `npm run check:amounts`. |
| `documentAmounts.cases.json` | Worked examples shared with the server; `npm run check:amounts` runs them and checks both files match the server's. |
| `preview.ts` | A form's figures before saving: `previewAmounts`, a line's VAT rate (`vatRateFor`), cents in and out (`toCents`, `fromCents`). |
| `totalsCheck.ts` | The total the user saw is sent as `expectedGrandTotal`; when the server's differs it saves nothing and answers with its figures. `useTotalsCheck` is the form's side, `serverFiguresOf` the api hooks' (no toast for it). |
| `lineForm.ts` | A product line on a form: its fields and checks (`lineSchema`), a new line (`newLine`), what is sent (`toItemInput`), and `lineAmounts`, the older calculation (version 1). |
| `LinesEditor.tsx` | The product lines of a quotation or invoice form: picker, quantities, prices, discounts, each line's breakdown and the totals. |
| `LineBreakdown.tsx` | One line's subtotal → discount → after discount → VAT → total, on forms and detail pages. |
| `TotalsSummary.tsx` | A form's totals box. |
| `TotalsChangedDialog.tsx` | "The figures changed, nothing was saved", with the server's figures and Save with these figures. |

Quotations and sales invoices use the version 2 calculation (`preview.ts`). Purchase orders, repair invoices and
warranty invoices still use version 1 (`lineAmounts`), like their server, until each moves to version 2 with its
server step.
