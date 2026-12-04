import { liveList } from "@/app/liveList"
import { fetchSuppliersByIds } from "./api"
import type { SupplierRow } from "./types"

// The suppliers list, kept live by `supplier` events (app/liveList.ts).
export const liveSuppliers = liveList<SupplierRow>({
  key: "suppliers",
  event: "supplier",
  fetchByIds: fetchSuppliersByIds,
})
