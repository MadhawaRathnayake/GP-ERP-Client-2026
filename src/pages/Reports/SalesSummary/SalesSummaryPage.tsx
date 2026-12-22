import { CheckIcon, ChevronDownIcon, CircleAlertIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, Pie, PieChart, XAxis, YAxis } from "recharts"
import { useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { PdfButtons } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ApiError } from "@/lib/http"
import { useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useBranches } from "@/pages/Admin/api"
import { useSalesManagers } from "@/pages/MoneyDocuments/Quotations/api"
import { glass } from "@/pages/Reports/ReportFilters"
import { reportFileName } from "@/pages/Reports/reportFilterParams"
import { ReportTotals } from "@/pages/Reports/ReportTotals"
import { useSalesSummary } from "./api"
import { monthLabel, percentText, salesSummaryTypeLabels, type SalesSummaryType } from "./types"

const chartCardClass =
  "rounded-xl border border-foreground/10 bg-card/55 p-5 shadow-[0_-1px_2px_rgb(0_0_0/0.02),0_4px_8px_-3px_rgb(0_0_0/0.11)] inset-shadow-sm inset-shadow-white/70 backdrop-blur-md dark:border-white/10 dark:bg-card/50 dark:shadow-[0_-1px_2px_rgb(0_0_0/0.12),0_4px_8px_-3px_rgb(0_0_0/0.4)] dark:inset-shadow-white/10"

const netConfig = {
  net: { label: "Net", color: "var(--chart-1)" },
} satisfies ChartConfig
const monthColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--muted-foreground)"]
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]
const allTypes = Object.keys(salesSummaryTypeLabels) as SalesSummaryType[]
const ALL = "all"

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function SalesSummaryPage() {
  const format = useFormat()
  const me = useMe().data
  const shared = useBranchFilter()
  const { data: branches } = useBranches()
  const salesManagers = useSalesManagers()
  const [searchParams, setSearchParams] = useSearchParams()
  // Unlike the lists, a summary opens on all branches, so "My branch" is saved as its id.
  const branch =
    searchParams.get("branch") === null
      ? { ...shared, value: "all", branchId: undefined }
      : {
          ...shared,
          set: (next: string) => shared.set(next === "mine" && me ? String(me.branch.id) : next),
        }
  const monthParam = searchParams.get("month")
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : currentMonth()
  const chosenTypes = allTypes.filter((type) => searchParams.get("types")?.split(",").includes(type))
  const types = chosenTypes.length > 0 ? chosenTypes : (["sales"] as SalesSummaryType[])
  const salesPersonId = searchParams.get("salesPerson") || undefined
  const filters = {
    month,
    types: types.join(","),
    branchId: branch.branchId,
    salesPersonId,
  }
  const [applied, setApplied] = useState(filters)
  const [shownMonths, setShownMonths] = useState([0])
  const pending = JSON.stringify(applied) !== JSON.stringify(filters)
  const summary = useSalesSummary(applied)
  const [year, monthNumber] = month.split("-").map(Number)
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: thisYear - 2019 }, (_, index) => thisYear - index)

  const branchName = branch.value === "all" ? "All branches" : (branches?.find((one) => one.id === branch.branchId)?.name ?? "")

  const typeNames = types.map((type) => salesSummaryTypeLabels[type]).join(", ")

  const salesPersonName = salesPersonId
    ? (salesManagers.data?.find((one) => one.id === salesPersonId)?.name ?? salesPersonId)
    : "All sales people"

  const details = [
    { label: "Month", value: monthLabel(month, "long") },
    { label: "Types", value: typeNames },
    { label: "Branch", value: branchName },
    { label: "Sales person", value: salesPersonName },
  ]

  const data = summary.data

  const totals = data
    ? [
        {
          label: "Net (without VAT)",
          value: format.money(Number(data.totals.net)),
          pill: "bg-status-confirmed",
        },
        {
          label: "VAT",
          value: format.money(Number(data.totals.vat)),
          pill: "bg-chart-5",
        },
        {
          label: "Total with VAT",
          value: format.money(Number(data.totals.totalWithVat)),
          pill: "bg-status-done",
        },
        {
          label: "Invoices",
          value: data.totals.invoiceCount.toLocaleString(),
          pill: "bg-chart-1",
        },
        {
          label: "Cancelled",
          value: `${data.totals.cancelledCount.toLocaleString()} · ${format.money(Number(data.totals.cancelledNet))}`,
          pill: "bg-destructive",
        },
        {
          label: "Growth",
          value: percentText(data.totals.growthPercent),
          pill: "bg-chart-2",
        },
        {
          label: "Average per day",
          value: format.money(Number(data.totals.averagePerDay)),
          pill: "bg-status-open",
        },
        {
          label: "Highest day",
          value: data.totals.highestDay
            ? `${format.date(data.totals.highestDay.date)} · ${format.money(Number(data.totals.highestDay.net))}`
            : "—",
          pill: "bg-chart-3",
        },
      ]
    : []

  const set = (changes: Record<string, string>) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value)
          else next.delete(name)
        }
        return next
      },
      { replace: true },
    )

  const toggleType = (type: SalesSummaryType, checked: boolean) =>
    set({
      types: allTypes.filter((one) => (one === type ? checked : types.includes(one))).join(","),
    })

  const fileName = reportFileName("Sales summary", [month, typeNames, branchName], Boolean(salesPersonId), "pdf")

  // Charts need numbers; the values shown in tooltips and tables are still the server's, formatted.
  const monthBars = data ? [...data.months].reverse().map((one) => ({ label: monthLabel(one.month, "short", false), net: Number(one.net) })) : []
  const months = data?.months ?? []
  const toggleMonth = (index: number) =>
    setShownMonths((current) => (current.includes(index) ? current.filter((one) => one !== index) : [...current, index]))
  const dayConfig: ChartConfig = Object.fromEntries(
    months.map((one, index) => [`month${index}`, { label: monthLabel(one.month), color: monthColors[index] }]),
  )
  const longestMonth = Math.max(0, ...months.map((one) => one.days.length))
  const dayPoints = Array.from({ length: longestMonth }, (_, index) => {
    const point: Record<string, number> = { day: index + 1 }
    months.forEach((one, monthIndex) => {
      const day = one.days[index]
      if (day) point[`month${monthIndex}`] = Number(day.net)
    })
    return point
  })
  const dailyTooltipRow = (value: unknown, name: unknown) => (
    <div className="flex w-full items-center gap-2">
      <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: dayConfig[String(name)]?.color }} />
      <span className="text-muted-foreground">{dayConfig[String(name)]?.label}</span>
      <span className="ml-auto font-mono font-medium tabular-nums">{format.money(Number(value))}</span>
    </div>
  )
  const categorySlices =
    data?.categories.map((category, index) => ({
      ...category,
      value: Number(category.net),
      fill: `var(--chart-${(index % 5) + 1})`,
    })) ?? []

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Sales summary</h1>
        {data && (
          <PdfButtons
            disabledReason={pending ? "Press Apply first: the PDF shows the summary for the filters chosen." : undefined}
            fileName={fileName}
            document={() =>
              import("./SalesSummaryDocument").then((module) => (
                <module.SalesSummaryDocument
                  summary={data}
                  totals={totals}
                  details={[
                    ...details,
                    { label: "Generated", value: format.dateTime(new Date().toISOString()) },
                  ]}
                  format={format}
                />
              ))
            }
          />
        )}
      </TopBarActions>
      <div className="flex flex-wrap items-center gap-2">
        <div className={cn(glass, "flex h-10 items-center gap-1 pl-3 text-sm")}>
          <span className="text-muted-foreground">Month</span>
          <Select value={String(monthNumber)} onValueChange={(value) => set({ month: `${year}-${value.padStart(2, "0")}` })}>
            <SelectTrigger className="h-8 w-32 border-0 bg-transparent shadow-none dark:bg-transparent" aria-label="Month">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthNames.map((name, index) => (
                <SelectItem key={name} value={String(index + 1)}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(value) => set({ month: `${value}-${String(monthNumber).padStart(2, "0")}` })}>
            <SelectTrigger className="h-8 w-24 border-0 bg-transparent shadow-none dark:bg-transparent" aria-label="Year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((one) => (
                <SelectItem key={one} value={String(one)}>
                  {one}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={cn(glass, "flex h-10 w-64 items-center gap-2 px-3 text-sm")}>
              <span className="text-muted-foreground">Types:</span>
              <span className="truncate">{typeNames}</span>
              <ChevronDownIcon className="ml-auto size-4 opacity-50" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            {allTypes.map((type) => (
              <DropdownMenuCheckboxItem
                key={type}
                checked={types.includes(type)}
                disabled={types.length === 1 && types.includes(type)}
                onCheckedChange={(checked) => toggleType(type, checked)}
                onSelect={(event) => event.preventDefault()}
              >
                {salesSummaryTypeLabels[type]}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-64")} />
        <Select value={salesPersonId ?? ALL} onValueChange={(value) => set({ salesPerson: value === ALL ? "" : value })}>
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
        <Button variant="strong" className="h-10 px-4" disabled={!pending} onClick={() => setApplied(filters)}>
          <CheckIcon />
          Apply
        </Button>
      </div>
      {summary.error instanceof ApiError && summary.error.status === 400 ? (
        <Card className="flex-row items-center gap-3 px-6 py-5 text-sm shadow-card">
          <CircleAlertIcon className="size-5 shrink-0 text-destructive" />
          {summary.error.message}
        </Card>
      ) : summary.error ? (
        <QueryError error={summary.error} />
      ) : !data ? (
        <PageLoader />
      ) : (
        <>
          <ReportTotals totals={totals} />
          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard title="Daily net" note="Add a month to compare" className="lg:col-span-2">
              <div className="mb-3 flex flex-wrap gap-2">
                {months.map((one, index) => {
                  const shown = shownMonths.includes(index)
                  return (
                    <button
                      key={one.month}
                      type="button"
                      aria-pressed={shown}
                      onClick={() => toggleMonth(index)}
                      className={cn(
                        "flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors",
                        shown ? "border-foreground/20 bg-card text-foreground" : "border-dashed border-foreground/15 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="size-2 rounded-full" style={{ background: shown ? monthColors[index] : "transparent", outline: `1px solid ${monthColors[index]}` }} />
                      {monthLabel(one.month)}
                    </button>
                  )
                })}
              </div>
              <ChartContainer config={dayConfig} className="h-72 w-full">
                <ComposedChart data={dayPoints} margin={{ left: 4, right: 4 }}>
                  <defs>
                    <linearGradient id="dailyNetFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-month0)" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="var(--color-month0)" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} />
                  <YAxis hide />
                  <ChartTooltip
                    content={<ChartTooltipContent labelFormatter={(_, payload) => `Day ${payload[0]?.payload.day}`} formatter={dailyTooltipRow} />}
                  />
                  {[...shownMonths]
                    .sort((a, b) => b - a)
                    .map((index) =>
                      index === 0 ? (
                        <Area key={index} dataKey="month0" type="monotone" stroke="var(--color-month0)" strokeWidth={2.5} fill="url(#dailyNetFill)" />
                      ) : (
                        <Line key={index} dataKey={`month${index}`} type="monotone" stroke={`var(--color-month${index})`} strokeWidth={1.5} dot={false} />
                      ),
                    )}
                </ComposedChart>
              </ChartContainer>
            </ChartCard>
            <ChartCard title="Categories" note="Share of the month's net">
              {categorySlices.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No sales this month.</p>
              ) : (
                <>
                  <ChartContainer config={{}} className="mx-auto aspect-square h-40">
                    <PieChart>
                      <ChartTooltip
                        content={<ChartTooltipContent hideLabel nameKey="name" formatter={(value) => format.money(Number(value))} />}
                      />
                      <Pie data={categorySlices} dataKey="value" nameKey="name" innerRadius={45} strokeWidth={2} />
                    </PieChart>
                  </ChartContainer>
                  <ul className="mt-4 space-y-1.5 text-sm">
                    {categorySlices.map((category) => (
                      <li key={category.name} className="flex items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: category.fill }} />
                        <span className="truncate">{category.name}</span>
                        <span className="ml-auto text-muted-foreground tabular-nums">{percentText(category.percentOfMonth, false)}</span>
                        <span className="w-28 text-right tabular-nums">{format.money(Number(category.net))}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </ChartCard>
            <ChartCard title="Last 6 months" note="Net without VAT">
              <ChartContainer config={netConfig} className="h-64 w-full">
                <BarChart data={monthBars}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis hide />
                  <ChartTooltip content={<ChartTooltipContent formatter={(value) => format.money(Number(value))} />} />
                  <Bar dataKey="net" fill="var(--color-net)" radius={6} />
                </BarChart>
              </ChartContainer>
            </ChartCard>
            <ChartCard title="Month by month" className="lg:col-span-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                    <TableHead className="text-right">VAT</TableHead>
                    <TableHead className="text-right">Total with VAT</TableHead>
                    <TableHead className="text-right">Invoices</TableHead>
                    <TableHead className="text-right">Cancelled</TableHead>
                    <TableHead className="text-right">Change</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="tabular-nums">
                  {data.months.map((one) => (
                    <TableRow key={one.month}>
                      <TableCell>{monthLabel(one.month, "long")}</TableCell>
                      <TableCell className="text-right font-medium">{format.money(Number(one.net))}</TableCell>
                      <TableCell className="text-right">{format.money(Number(one.vat))}</TableCell>
                      <TableCell className="text-right">{format.money(Number(one.totalWithVat))}</TableCell>
                      <TableCell className="text-right">{one.invoiceCount.toLocaleString()}</TableCell>
                      <TableCell className="text-right text-destructive">
                        {one.cancelledCount > 0 && `${one.cancelledCount} · ${format.money(Number(one.cancelledNet))}`}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right",
                          one.changePercent !== null && (one.changePercent < 0 ? "text-destructive" : "text-status-confirmed"),
                        )}
                      >
                        {percentText(one.changePercent)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ChartCard>
          </div>
          <ChartCard title="Top 10 customers">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Sales person</TableHead>
                  <TableHead className="text-right">Invoices</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="tabular-nums">
                {data.customers.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>{customer.name}</TableCell>
                    <TableCell className="text-muted-foreground">{customer.salesPerson ?? "—"}</TableCell>
                    <TableCell className="text-right">{customer.invoiceCount.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-medium">{format.money(Number(customer.net))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ChartCard>
        </>
      )}
    </div>
  )
}

function ChartCard({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cn(chartCardClass, className)}>
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}
