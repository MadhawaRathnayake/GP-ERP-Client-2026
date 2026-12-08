import { liveList } from "@/app/liveList"
import { madeSinceWindow } from "@/lib/listParams"
import { fetchRecentRepairs, fetchRepairsByIds } from "./api"
import type { RepairSummary } from "./types"

// The repairs list, kept live by `repair` events (app/liveList.ts).
export const liveRepairs = liveList<RepairSummary>({
  key: "repairs",
  event: "repair",
  fetchByIds: fetchRepairsByIds,
  fetchRecent: fetchRecentRepairs,
  // Advanced search's results and how many there are.
  alsoRefresh: [
    ["repairs", "search"],
    ["repairs", "count"],
  ],
  inList: madeSinceWindow,
})
