import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchRecentRepairInvoices, fetchRepairInvoicesByIds } from "./api"
import type { RepairInvoiceSummary } from "./types"

// The repair invoices list, kept live by `repairInvoice` events (app/liveList.ts).
export const liveRepairInvoices = liveList<RepairInvoiceSummary>({
  key: "repair-invoices",
  event: "repairInvoice",
  fetchByIds: fetchRepairInvoicesByIds,
  fetchRecent: fetchRecentRepairInvoices,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["repair-invoices", "search"],
    ["repair-invoices", "count"],
  ],
  inList: madeSinceWindow,
})
