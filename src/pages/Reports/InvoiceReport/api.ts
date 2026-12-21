import { useQuery } from "@tanstack/react-query"
import { http } from "@/lib/http"
import type { InvoiceReport, InvoiceReportFilters } from "./types"

export async function fetchInvoiceReport(filters: InvoiceReportFilters): Promise<InvoiceReport> {
  const { data } = await http.get<InvoiceReport>("/invoice-report", { params: filters })
  return data
}

// The Excel is built on the server (every detail of each invoice); this saves it as a file.
export async function downloadInvoiceReportExcel(filters: InvoiceReportFilters) {
  const { data } = await http.get<Blob>("/invoice-report/excel", { params: filters, responseType: "blob" })
  const url = URL.createObjectURL(data)
  const link = document.createElement("a")
  link.href = url
  link.download = `invoice-report-${filters.from}-${filters.to}.xlsx`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// Read live on every visit: no staleTime, nothing kept beyond TanStack Query's default.
export function useInvoiceReport(filters: InvoiceReportFilters) {
  return useQuery({ queryKey: ["invoice-report", filters], queryFn: () => fetchInvoiceReport(filters) })
}
