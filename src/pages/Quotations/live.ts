import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchQuotationsByIds, fetchRecentQuotations } from "./api"
import type { QuotationSummary } from "./types"

// The quotations list, kept live by `quotation` events (app/liveList.ts).
export const liveQuotations = liveList<QuotationSummary>({
  key: "quotations",
  event: "quotation",
  fetchByIds: fetchQuotationsByIds,
  fetchRecent: fetchRecentQuotations,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["quotations", "search"],
    ["quotations", "count"],
  ],
  inList: madeSinceWindow,
})
