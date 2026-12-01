import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { http } from "@/lib/http"

import type { SalesOrder, SalesOrderPage, SalesOrderQuery } from "./types"

// Searched, sorted and paged on the server: an order reads several tables, so only the page shown is loaded. Read only;
// orders change through their quotations, invoices and delivery notes. Kept fresh by their live events (live.ts).

export async function fetchSalesOrders({ q, ...params }: SalesOrderQuery): Promise<SalesOrderPage> {
  const { data } = await http.get<SalesOrderPage>("/sales-orders", { params: { ...params, q: q || undefined } })
  return data
}

export async function fetchSalesOrder(id: number): Promise<SalesOrder> {
  const { data } = await http.get<SalesOrder>(`/sales-orders/${id}`)
  return data
}

export function useSalesOrders(query: SalesOrderQuery) {
  return useQuery({
    queryKey: ["sales-orders", "list", query],
    queryFn: () => fetchSalesOrders(query),
    // The old page stays on screen while the next one loads.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useSalesOrder(id: number) {
  return useQuery({
    queryKey: ["sales-orders", "detail", id],
    queryFn: () => fetchSalesOrder(id),
  })
}
