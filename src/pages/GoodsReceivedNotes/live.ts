import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchGoodsReceivedNotesByIds, fetchRecentGoodsReceivedNotes } from "./api"
import type { GoodsReceivedNoteSummary } from "./types"

// The goods-received-notes list, kept live by `goodsReceivedNote` events (app/liveList.ts).
export const liveGoodsReceivedNotes = liveList<GoodsReceivedNoteSummary>({
  key: "goods-received-notes",
  event: "goodsReceivedNote",
  fetchByIds: fetchGoodsReceivedNotesByIds,
  fetchRecent: fetchRecentGoodsReceivedNotes,
  // The IR and PO pages show their order's receipt, and Advanced search's results and how many there are.
  alsoRefresh: [
    ["goods-received-notes", "order"],
    ["goods-received-notes", "search"],
    ["goods-received-notes", "count"],
  ],
  inList: madeSinceWindow,
})
