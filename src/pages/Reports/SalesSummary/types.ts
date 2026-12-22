export type SalesSummaryType = "sales" | "service" | "warranty"

export interface SalesSummaryFilters {
  month: string
  types: string
  branchId?: number
  salesPersonId?: string
}

export interface SalesSummaryMonth {
  month: string
  invoiceCount: number
  cancelledCount: number
  salesNet: string
  cancelledNet: string
  net: string
  vat: string
  totalWithVat: string
  changePercent: number | null
  days: { date: string; net: string }[]
}

export interface SalesSummaryTotals {
  net: string
  vat: string
  totalWithVat: string
  invoiceCount: number
  cancelledCount: number
  cancelledNet: string
  growthPercent: number | null
  averagePerDay: string
  highestDay: { date: string; net: string } | null
  daysWithSales: number
}

export interface SalesSummary {
  month: string
  months: SalesSummaryMonth[]
  totals: SalesSummaryTotals
  days: { date: string; net: string }[]
  categories: { name: string; net: string; percentOfMonth: number }[]
  customers: {
    id: string
    name: string
    salesPerson: string | null
    net: string
    invoiceCount: number
  }[]
}

export const salesSummaryTypeLabels: Record<SalesSummaryType, string> = {
  sales: "Sales",
  service: "Service",
  warranty: "Warranty",
}

export function monthLabel(month: string, style: "short" | "long" = "short", withYear = true) {
  const [year, number] = month.split("-").map(Number)
  return new Date(year, number - 1, 1).toLocaleString(undefined, {
    month: style,
    year: withYear ? "numeric" : undefined,
  })
}

export function percentText(value: number | null, signed = true) {
  if (value === null) return "—"
  return `${signed && value > 0 ? "+" : ""}${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
}
