import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchInvoicesByIds, fetchRecentInvoices } from "./api"
import { hasCancelRequest, type InvoiceSummary } from "./types"

// The invoices list, kept live by `invoice` events (app/liveList.ts).
export const liveInvoices = liveList<InvoiceSummary>({
  key: "invoices",
  event: "invoice",
  fetchByIds: fetchInvoicesByIds,
  fetchRecent: fetchRecentInvoices,
  // A quotation's invoices, Advanced search's results and how many there are.
  alsoRefresh: [
    ["invoices", "quotation"],
    ["invoices", "search"],
    ["invoices", "count"],
  ],
  // An older one asked to be cancelled joins too, as the server's window holds it (an approver must find it).
  inList: (row) => madeSinceWindow(row) || hasCancelRequest(row),
})
