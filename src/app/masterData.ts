import { useQueries } from "@tanstack/react-query"

import { useCan, type PermissionKey } from "@/app/auth"
import { customersQuery } from "@/pages/Customers/api"
import { productsQuery } from "@/pages/Products/api"
import { suppliersQuery } from "@/pages/Suppliers/api"

// Master data: the customers, suppliers and products lists that every page relies on (pickers, forms, lists). They
// start loading right after sign-in (AppLayout), in the background, so the first screen never waits for them and a
// form opened later usually finds them ready. Once loaded, the live stream keeps them current (each feature's live.ts).
// A list the user's role can't view is skipped: the server would refuse it.

export type MasterList = "customers" | "suppliers" | "products"

export const allMasterLists: readonly MasterList[] = ["customers", "suppliers", "products"]

const masterLists = {
  customers: { query: customersQuery, permission: "CUSTOMERS.VIEW" },
  suppliers: { query: suppliersQuery, permission: "SUPPLIERS.VIEW" },
  products: { query: productsQuery, permission: "PRODUCTS.VIEW" },
} satisfies Record<MasterList, { query: object; permission: PermissionKey }>

export interface MasterDataState {
  // Every list asked for (that the user may view) is loaded from the server.
  ready: boolean
  error: Error | null
}

// Loads these lists, if they aren't already, and says whether they're ready. Re-renders only when that answer changes,
// not when a list's rows change.
export function useMasterData(lists: readonly MasterList[]): MasterDataState {
  const can = useCan()
  const allowed = lists.filter((list) => can(masterLists[list].permission))
  return useQueries({
    queries: allowed.map((list) => masterLists[list].query),
    combine: (results) => ({
      ready: results.every((result) => result.isSuccess),
      error: results.find((result) => result.error)?.error ?? null,
    }),
  })
}
