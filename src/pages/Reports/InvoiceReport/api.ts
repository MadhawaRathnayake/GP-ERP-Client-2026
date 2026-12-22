import { useQuery } from "@tanstack/react-query"
import { http } from "@/lib/http"
import type { InvoiceReport, InvoiceReportFilters } from "./types"

export async function fetchInvoiceReport(filters: InvoiceReportFilters): Promise<InvoiceReport> {
  const { data } = await http.get<InvoiceReport>("/invoice-report", { params: filters })
  return data
}

export async function downloadInvoiceReportExcel(filters: InvoiceReportFilters, fileName: string) {
  const { data } = await http.get<Blob>("/invoice-report/excel", { params: filters, responseType: "blob" })
  const url = URL.createObjectURL(data)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function useInvoiceReport(filters: InvoiceReportFilters) {
  return useQuery({ queryKey: ["invoice-report", filters], queryFn: () => fetchInvoiceReport(filters) })
}
