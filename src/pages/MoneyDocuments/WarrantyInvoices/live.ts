import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchRecentWarrantyInvoices, fetchWarrantyInvoicesByIds } from "./api"
import type { WarrantyInvoiceSummary } from "./types"

// The warranty invoices list, kept live by `warrantyInvoice` events (app/liveList.ts).
export const liveWarrantyInvoices = liveList<WarrantyInvoiceSummary>({
  key: "warranty-invoices",
  event: "warrantyInvoice",
  fetchByIds: fetchWarrantyInvoicesByIds,
  fetchRecent: fetchRecentWarrantyInvoices,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["warranty-invoices", "search"],
    ["warranty-invoices", "count"],
  ],
  inList: madeSinceWindow,
})
