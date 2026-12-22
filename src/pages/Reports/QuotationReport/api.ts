import { useQuery } from "@tanstack/react-query"
import { http } from "@/lib/http"
import type { QuotationReport, QuotationReportFilters } from "./types"

export async function fetchQuotationReport(filters: QuotationReportFilters): Promise<QuotationReport> {
  const { data } = await http.get<QuotationReport>("/quotation-report", { params: filters })
  return data
}

export async function downloadQuotationReportExcel(filters: QuotationReportFilters, fileName: string) {
  const { data } = await http.get<Blob>("/quotation-report/excel", { params: filters, responseType: "blob" })
  const url = URL.createObjectURL(data)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function useQuotationReport(filters: QuotationReportFilters) {
  return useQuery({ queryKey: ["quotation-report", filters], queryFn: () => fetchQuotationReport(filters) })
}
