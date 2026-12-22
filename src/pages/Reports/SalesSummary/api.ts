import { useQuery } from "@tanstack/react-query"
import { http } from "@/lib/http"
import type { SalesSummary, SalesSummaryFilters } from "./types"

export async function fetchSalesSummary(filters: SalesSummaryFilters): Promise<SalesSummary> {
  const { data } = await http.get<SalesSummary>("/sales-summary", {
    params: filters,
  })
  return data
}

export function useSalesSummary(filters: SalesSummaryFilters) {
  return useQuery({
    queryKey: ["sales-summary", filters],
    queryFn: () => fetchSalesSummary(filters),
  })
}
