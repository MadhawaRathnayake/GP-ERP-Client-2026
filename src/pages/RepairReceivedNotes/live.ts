import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchRecentRepairReceivedNotes, fetchRepairReceivedNotesByIds } from "./api"
import type { RepairReceivedNoteSummary } from "./types"

// The repair-received-notes list, kept live by `repairReceivedNote` events (app/liveList.ts).
export const liveRepairReceivedNotes = liveList<RepairReceivedNoteSummary>({
  key: "repair-received-notes",
  event: "repairReceivedNote",
  fetchByIds: fetchRepairReceivedNotesByIds,
  fetchRecent: fetchRecentRepairReceivedNotes,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["repair-received-notes", "search"],
    ["repair-received-notes", "count"],
  ],
  inList: madeSinceWindow,
})
