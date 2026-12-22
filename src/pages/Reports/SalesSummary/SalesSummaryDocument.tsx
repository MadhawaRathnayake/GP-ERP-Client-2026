import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import { ReportPdfHeader, type ReportPdfDetail } from "@/pages/Reports/ReportPdfHeader"
import { monthLabel, percentText, type SalesSummary } from "./types"

const pageSize = "A4"
const pageOrientation = "portrait"
const shownCategories = 10

const borderColor = "#e2e2e2"
const mutedColor = "#666666"
const barColor = "#3b6fd8"

const monthColumns = [
  { header: "Month", width: "17%" },
  { header: "Net", width: "16%", right: true },
  { header: "VAT", width: "14%", right: true },
  { header: "Total with VAT", width: "16%", right: true },
  { header: "Invoices", width: "9%", right: true },
  { header: "Cancelled", width: "18%", right: true },
  { header: "Change", width: "10%", right: true },
]

const categoryColumns = [
  { header: "Category", width: "46%" },
  { header: "Share", width: "18%", right: true },
  { header: "Net", width: "36%", right: true },
]

const customerColumns = [
  { header: "Customer", width: "40%" },
  { header: "Sales person", width: "26%" },
  { header: "Inv.", width: "10%", right: true },
  { header: "Net", width: "24%", right: true },
]

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: "Helvetica" },
  box: { borderWidth: 0.75, borderColor, borderRadius: 3, marginBottom: 10 },
  boxTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderBottomWidth: 0.75,
    borderBottomColor: borderColor,
  },
  figures: { flexDirection: "row", flexWrap: "wrap" },
  figure: { width: "25%", paddingHorizontal: 8, paddingVertical: 6 },
  figureLabel: { color: mutedColor },
  figureValue: { fontSize: 10, fontFamily: "Helvetica-Bold", marginTop: 2 },
  mainValue: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 1 },
  row: { flexDirection: "row", paddingHorizontal: 5, paddingVertical: 3, borderTopWidth: 0.5, borderTopColor: borderColor },
  head: { flexDirection: "row", paddingHorizontal: 5, paddingVertical: 3, backgroundColor: "#f6f6f6", color: mutedColor },
  cell: { paddingHorizontal: 3 },
  side: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  days: { flexDirection: "row", alignItems: "flex-end", height: 70, gap: 2, paddingHorizontal: 8, paddingTop: 8 },
  day: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: 62 },
  dayLabel: { fontSize: 5.5, color: mutedColor, marginTop: 2 },
  note: { color: mutedColor, paddingHorizontal: 8, paddingVertical: 4, borderTopWidth: 0.5, borderTopColor: borderColor },
})

interface SalesSummaryDocumentProps {
  summary: SalesSummary
  totals: { label: string; value: string }[]
  details: ReportPdfDetail[]
  format: { money: (value: number) => string; date: (iso: string) => string }
}

interface Column {
  header: string
  width: string
  right?: boolean
}

export function SalesSummaryDocument({ summary, totals, details, format }: SalesSummaryDocumentProps) {
  const largestDay = Math.max(0, ...summary.days.map((day) => Number(day.net)))
  const categories = summary.categories.slice(0, shownCategories)
  const hiddenCategories = summary.categories.length - categories.length
  return (
    <Document title="Sales summary">
      <Page size={pageSize} orientation={pageOrientation} style={styles.page} wrap={false}>
        <ReportPdfHeader title="Sales summary" details={details} />
        <View style={[styles.box, styles.figures]}>
          {totals.map((total, index) => (
            <View key={total.label} style={styles.figure}>
              <Text style={styles.figureLabel}>{total.label}</Text>
              <Text style={index === 0 ? styles.mainValue : styles.figureValue}>{total.value}</Text>
            </View>
          ))}
        </View>
        <Box title="Last 6 months">
          <Row columns={monthColumns} cells={monthColumns.map((column) => column.header)} head />
          {summary.months.map((one) => (
            <Row
              key={one.month}
              columns={monthColumns}
              cells={[
                monthLabel(one.month, "long"),
                format.money(Number(one.net)),
                format.money(Number(one.vat)),
                format.money(Number(one.totalWithVat)),
                one.invoiceCount.toLocaleString(),
                one.cancelledCount > 0 ? `${one.cancelledCount} · ${format.money(Number(one.cancelledNet))}` : "—",
                percentText(one.changePercent),
              ]}
            />
          ))}
        </Box>
        <Box title={`Daily net · ${monthLabel(summary.month, "long")}`}>
          <View style={styles.days}>
            {summary.days.map((day) => (
              <View key={day.date} style={styles.day}>
                <View style={{ width: "100%", height: share(day.net, largestDay), backgroundColor: barColor }} />
                <Text style={styles.dayLabel}>{Number(day.date.slice(8))}</Text>
              </View>
            ))}
          </View>
        </Box>
        <View style={styles.side}>
          <View style={styles.half}>
            <Box title="Categories">
              <Row columns={categoryColumns} cells={categoryColumns.map((column) => column.header)} head />
              {categories.map((category) => (
                <Row
                  key={category.name}
                  columns={categoryColumns}
                  cells={[category.name, percentText(category.percentOfMonth, false), format.money(Number(category.net))]}
                />
              ))}
              {hiddenCategories > 0 && <Text style={styles.note}>and {hiddenCategories} more on screen</Text>}
            </Box>
          </View>
          <View style={styles.half}>
            <Box title="Top 10 customers">
              <Row columns={customerColumns} cells={customerColumns.map((column) => column.header)} head />
              {summary.customers.map((customer) => (
                <Row
                  key={customer.id}
                  columns={customerColumns}
                  cells={[customer.name, customer.salesPerson ?? "—", customer.invoiceCount.toLocaleString(), format.money(Number(customer.net))]}
                />
              ))}
            </Box>
          </View>
        </View>
      </Page>
    </Document>
  )
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>{title}</Text>
      {children}
    </View>
  )
}

function Row({ columns, cells, head }: { columns: Column[]; cells: string[]; head?: boolean }) {
  return (
    <View style={head ? styles.head : styles.row}>
      {cells.map((cell, index) => (
        <Text
          key={columns[index].header}
          style={[styles.cell, { width: columns[index].width, textAlign: columns[index].right ? "right" : "left" }]}
          wrap={false}
        >
          {cell}
        </Text>
      ))}
    </View>
  )
}

function share(value: string, largest: number) {
  return `${largest > 0 ? Math.max(0, (Number(value) / largest) * 100) : 0}%`
}
