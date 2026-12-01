import type { QueryClient } from "@tanstack/react-query"

import type { LiveHandler } from "@/app/liveEvents"

// The purchase overview shows one page from the server, so a change to any requisition, purchase order or GRN reloads
// the open page and order (only those that are on screen; the others refetch when next opened). A burst of changes
// reloads once.
const BATCH_MS = 500

export function liveProcurementOrders(queryClient: QueryClient): LiveHandler {
  let timer: ReturnType<typeof setTimeout> | undefined
  const refresh = () => {
    timer ??= setTimeout(() => {
      timer = undefined
      void queryClient.invalidateQueries({ queryKey: ["procurement-orders"] })
    }, BATCH_MS)
  }
  return {
    events: { internalRequisition: refresh, purchaseOrder: refresh, goodsReceivedNote: refresh },
    reload: () => queryClient.invalidateQueries({ queryKey: ["procurement-orders"] }),
    stop: () => clearTimeout(timer),
  }
}
