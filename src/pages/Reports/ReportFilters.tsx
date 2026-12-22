import { ChevronDownIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { paymentMethodLabels } from "@/pages/MoneyDocuments/Invoices/types"
import { useSalesManagers } from "@/pages/MoneyDocuments/Quotations/api"
import { amountPattern, type AdvancedFilters } from "./reportFilterParams"

export const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

// A select can't hold an empty value, so "all" stands for no filter.
const ALL = "all"

function dayOf(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

interface AdvancedFiltersButtonProps {
  filters: AdvancedFilters
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface SharedAdvancedFiltersProps {
  filters: AdvancedFilters
  from: string
  to: string
  payment?: boolean
}

interface AmountInputProps {
  label: string
  value: string
  onCommit: (value: string) => void
}

export function AdvancedFiltersButton({ filters, open, onOpenChange }: AdvancedFiltersButtonProps) {
  return (
    // Clear always holds its place (hidden while nothing is set), so the filters never shift.
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className="flex items-center gap-1 rounded-sm px-1 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        Advanced filters
        <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      <button
        type="button"
        onClick={filters.clear}
        disabled={filters.count === 0}
        className={cn(
          "flex items-center gap-1 rounded-sm px-1 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          filters.count === 0 && "invisible",
        )}
      >
        <XIcon className="size-4" />
        Clear <span className="tabular-nums">({filters.count})</span>
      </button>
    </div>
  )
}

export function SharedAdvancedFilters({ filters, from, to, payment = true }: SharedAdvancedFiltersProps) {
  const salesManagers = useSalesManagers()
  const { values, set } = filters
  return (
    <>
      <MonthPicker from={from} to={to} onPick={(first, last) => set({ from: first, to: last })} />
      <CustomerPicker
        value={values.customer ?? ""}
        onChange={(id) => set({ customer: id })}
        className={cn(glass, "h-10 w-64")}
        aria-label="Customer"
      />
      <Select value={values.salesManager ?? ALL} onValueChange={(value) => set({ salesManager: value === ALL ? "" : value })}>
        <SelectTrigger className={cn(glass, "h-10 w-60")} aria-label="Sales person" disabled={!salesManagers.data}>
          <span className="text-muted-foreground">Sales person:</span>
          <SelectValue placeholder={salesManagers.isPending ? "Loading…" : "Not available"} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Everyone</SelectItem>
          {salesManagers.data?.map((user) => (
            <SelectItem key={user.id} value={user.id}>
              {user.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {payment && (
        <Select value={values.paymentMethod ?? ALL} onValueChange={(value) => set({ paymentMethod: value === ALL ? "" : value })}>
          <SelectTrigger className={cn(glass, "h-10 w-52")} aria-label="Payment method">
            <span className="text-muted-foreground">Payment:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any</SelectItem>
            {Object.entries(paymentMethodLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div className={cn(glass, "flex h-10 items-center gap-1 px-3 text-sm")}>
        <span className="text-muted-foreground">Amount</span>
        <AmountInput label="Lowest amount" value={filters.get("minAmount") ?? ""} onCommit={(value) => set({ minAmount: value })} />
        <span className="text-muted-foreground">–</span>
        <AmountInput label="Highest amount" value={filters.get("maxAmount") ?? ""} onCommit={(value) => set({ maxAmount: value })} />
      </div>
    </>
  )
}

function MonthPicker({ from, to, onPick }: { from: string; to: string; onPick: (from: string, to: string) => void }) {
  const [fromYear, fromMonth] = from.split("-").map(Number)
  const lastDay = new Date(fromYear, fromMonth, 0).getDate()
  const whole = from.endsWith("-01") && to === dayOf(fromYear, fromMonth - 1, lastDay)
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: thisYear - 2019 }, (_, index) => thisYear - index)
  const pick = (year: number, month: number) => onPick(dayOf(year, month, 1), dayOf(year, month, new Date(year, month + 1, 0).getDate()))
  return (
    <div className={cn(glass, "flex h-10 items-center gap-1 pl-3 text-sm")}>
      <span className="text-muted-foreground">Month</span>
      <Select value={whole ? String(fromMonth - 1) : ""} onValueChange={(value) => pick(fromYear, Number(value))}>
        <SelectTrigger className="h-8 w-32 border-0 bg-transparent shadow-none dark:bg-transparent" aria-label="Month">
          <SelectValue placeholder="Pick a month" />
        </SelectTrigger>
        <SelectContent>
          {monthNames.map((name, index) => (
            <SelectItem key={name} value={String(index)}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={String(fromYear)} onValueChange={(value) => pick(Number(value), fromMonth - 1)}>
        <SelectTrigger className="h-8 w-24 border-0 bg-transparent shadow-none dark:bg-transparent" aria-label="Year">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {years.map((year) => (
            <SelectItem key={year} value={String(year)}>
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

// Typing stays in the box; the filter changes (and the report reloads) on leaving it or pressing Enter.
function AmountInput({ label, value, onCommit }: AmountInputProps) {
  const [text, setText] = useState(value)
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setText(value)
  }
  const commit = () => {
    const next = text.trim().replace(/,/g, "")
    if (next === "" || amountPattern.test(next)) onCommit(next)
  }
  return (
    <Input
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
      inputMode="decimal"
      placeholder={label === "Lowest amount" ? "10000" : "50000"}
      aria-label={label}
      aria-invalid={text.trim() !== "" && !amountPattern.test(text.trim().replace(/,/g, ""))}
      className="h-8 w-28 border-0 bg-transparent px-1 text-right tabular-nums shadow-none aria-invalid:text-destructive dark:bg-transparent"
    />
  )
}
