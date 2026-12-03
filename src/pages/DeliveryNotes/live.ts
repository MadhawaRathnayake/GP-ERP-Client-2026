import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchDeliveryNotesByIds, fetchRecentDeliveryNotes } from "./api"
import type { DeliveryNoteSummary } from "./types"

// The delivery-notes list, kept live by `deliveryNote` events (app/liveList.ts).
export const liveDeliveryNotes = liveList<DeliveryNoteSummary>({
  key: "delivery-notes",
  event: "deliveryNote",
  fetchByIds: fetchDeliveryNotesByIds,
  fetchRecent: fetchRecentDeliveryNotes,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["delivery-notes", "search"],
    ["delivery-notes", "count"],
  ],
  inList: madeSinceWindow,
})
