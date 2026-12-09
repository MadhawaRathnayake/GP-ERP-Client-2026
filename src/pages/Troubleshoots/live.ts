import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchRecentTroubleshoots, fetchTroubleshootsByIds } from "./api"
import type { TroubleshootSummary } from "./types"

// The troubleshoots list, kept live by `troubleshoot` events (app/liveList.ts).
export const liveTroubleshoots = liveList<TroubleshootSummary>({
  key: "troubleshoots",
  event: "troubleshoot",
  fetchByIds: fetchTroubleshootsByIds,
  fetchRecent: fetchRecentTroubleshoots,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["troubleshoots", "search"],
    ["troubleshoots", "count"],
  ],
  inList: madeSinceWindow,
})
