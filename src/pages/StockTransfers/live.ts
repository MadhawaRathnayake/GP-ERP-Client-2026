import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchRecentStockTransfers, fetchStockTransfersByIds } from "./api"
import type { StockTransferSummary } from "./types"

// The stock-transfers list, kept live by `stockTransfer` events (app/liveList.ts).
export const liveStockTransfers = liveList<StockTransferSummary>({
  key: "stock-transfers",
  event: "stockTransfer",
  fetchByIds: fetchStockTransfersByIds,
  fetchRecent: fetchRecentStockTransfers,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["stock-transfers", "search"],
    ["stock-transfers", "count"],
  ],
  inList: madeSinceWindow,
})
