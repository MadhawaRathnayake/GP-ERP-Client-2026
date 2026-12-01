import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { http } from "@/lib/http"

import type { ProcurementOrder, ProcurementOrderPage, ProcurementOrderQuery } from "./types"

// Searched, sorted and paged on the server: an order reads several tables, so only the page shown is loaded. Read only;
// orders change through their requisitions, purchase orders and GRNs. Kept fresh by their live events (live.ts).

export async function fetchProcurementOrders({ q, ...params }: ProcurementOrderQuery): Promise<ProcurementOrderPage> {
  const { data } = await http.get<ProcurementOrderPage>("/procurement-orders", { params: { ...params, q: q || undefined } })
  return data
}

export async function fetchProcurementOrder(id: number): Promise<ProcurementOrder> {
  const { data } = await http.get<ProcurementOrder>(`/procurement-orders/${id}`)
  return data
}

export function useProcurementOrders(query: ProcurementOrderQuery) {
  return useQuery({
    queryKey: ["procurement-orders", "list", query],
    queryFn: () => fetchProcurementOrders(query),
    // The old page stays on screen while the next one loads.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useProcurementOrder(id: number) {
  return useQuery({
    queryKey: ["procurement-orders", "detail", id],
    queryFn: () => fetchProcurementOrder(id),
  })
}
