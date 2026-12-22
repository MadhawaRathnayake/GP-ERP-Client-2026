import { useSearchParams } from "react-router-dom"
import { useFormat } from "@/app/settings"
import { useCustomers } from "@/pages/Customers/api"
import { paymentMethodLabels, type PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"
import { useSalesManagers } from "@/pages/MoneyDocuments/Quotations/api"
import type { ReportPdfDetail } from "@/pages/Reports/ReportPdfHeader"

const sharedNames = ["customer", "salesManager", "paymentMethod", "minAmount", "maxAmount"]

export const amountPattern = /^\d{1,12}(\.\d{1,2})?$/

export type AdvancedFilters = ReturnType<typeof useAdvancedFilters>

export function useAdvancedFilters(extraNames: string[] = []) {
  const [searchParams, setSearchParams] = useSearchParams()
  const names = [...sharedNames, ...extraNames]
  const get = (name: string) => searchParams.get(name) || undefined
  const amount = (name: string) => {
    const value = get(name)
    return value && amountPattern.test(value) ? value : undefined
  }
  const method = get("paymentMethod")
  const values = {
    customer: get("customer"),
    salesManager: get("salesManager"),
    paymentMethod: method && method in paymentMethodLabels ? (method as PaymentMethod) : undefined,
    minAmount: amount("minAmount"),
    maxAmount: amount("maxAmount"),
  }
  const count = names.filter((name) => searchParams.get(name)).length
  const set = (changes: Record<string, string>) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value)
          else next.delete(name)
        }
        next.delete("page")
        return next
      },
      { replace: true },
    )
  const clear = () => set(Object.fromEntries(names.map((name) => [name, ""])))
  return { values, get, set, clear, count }
}

export function reportFileName(report: string, basics: string[], custom: boolean, extension: string) {
  const name = [report, ...basics.filter(Boolean), ...(custom ? ["Custom search"] : [])].join(" ")
  return `${name.replace(/[\\/:*?"<>|]/g, "")}.${extension}`
}

export function useSharedFilterDetails({ values }: AdvancedFilters) {
  const format = useFormat()
  const customers = useCustomers()
  const salesManagers = useSalesManagers()
  const details: ReportPdfDetail[] = []
  if (values.customer) {
    details.push({ label: "Customer", value: customers.data?.find((one) => one.id === values.customer)?.name ?? values.customer })
  }
  if (values.salesManager) {
    details.push({ label: "Sales person", value: salesManagers.data?.find((one) => one.id === values.salesManager)?.name ?? values.salesManager })
  }
  if (values.paymentMethod) details.push({ label: "Payment method", value: paymentMethodLabels[values.paymentMethod] })
  if (values.minAmount || values.maxAmount) {
    const min = values.minAmount ? format.money(Number(values.minAmount)) : "any"
    const max = values.maxAmount ? format.money(Number(values.maxAmount)) : "any"
    details.push({ label: "Amount", value: `${min} – ${max}` })
  }
  return details
}
