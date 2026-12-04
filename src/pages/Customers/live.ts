import { liveList } from "@/app/liveList"
import { fetchCustomersByIds } from "./api"
import type { CustomerRow } from "./types"

// The customers list, kept live by `customer` events (app/liveList.ts).
export const liveCustomers = liveList<CustomerRow>({
  key: "customers",
  event: "customer",
  fetchByIds: fetchCustomersByIds,
})
