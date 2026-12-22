import { useQuery } from "@tanstack/react-query"
import { http } from "@/lib/http"
import type { ItemReport, ItemReportFilters } from "./types"

export async function fetchItemReport(filters: ItemReportFilters): Promise<ItemReport> {
  const { data } = await http.get<ItemReport>("/item-report", { params: filters })
  return data
}

export async function downloadItemReportExcel(filters: ItemReportFilters, fileName: string) {
  const { data } = await http.get<Blob>("/item-report/excel", { params: filters, responseType: "blob" })
  const url = URL.createObjectURL(data)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function useItemReport(filters: ItemReportFilters) {
  return useQuery({ queryKey: ["item-report", filters], queryFn: () => fetchItemReport(filters) })
}
