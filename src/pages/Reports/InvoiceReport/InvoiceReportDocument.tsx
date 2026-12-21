import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import { company } from "@/app/company"
import { paymentMethodLabels } from "@/pages/MoneyDocuments/Invoices/types"
import { invoiceTypeLabels, type InvoiceReport } from "./types"

// The invoice report's PDF: exactly what the screen shows (its filters, totals, columns and rows), formatted with the
// screen's own format, so the two always agree. Every detail is in the Excel instead.

const columns = [
  { header: "Invoice No.", width: "15%" },
  { header: "Type", width: "8%" },
  { header: "Date", width: "10%" },
  { header: "Customer", width: "21%" },
  { header: "Sales person", width: "13%" },
  { header: "Branch", width: "11%" },
  { header: "Payment", width: "9%" },
  { header: "Total", width: "13%", right: true },
]

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: "Helvetica" },
  title: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  muted: { color: "#555555", marginTop: 2 },
  totals: { flexDirection: "row", gap: 16, marginVertical: 10 },
  totalLabel: { color: "#555555" },
  totalValue: { fontSize: 10, fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#cccccc", paddingVertical: 3 },
  head: { fontFamily: "Helvetica-Bold", backgroundColor: "#eeeeee" },
  cell: { paddingHorizontal: 3 },
})

interface InvoiceReportDocumentProps {
  report: InvoiceReport
  // The filters line, as the screen words it.
  period: string
  format: { money: (value: number) => string; date: (iso: string) => string }
}

export function InvoiceReportDocument({ report, period, format }: InvoiceReportDocumentProps) {
  const totals = [
    { label: "Invoices", value: report.totals.invoices.toLocaleString() },
    { label: "Discount", value: format.money(report.totals.discount) },
    { label: "VAT", value: format.money(report.totals.vat) },
    { label: "Total", value: format.money(report.totals.total) },
    { label: `Cancelled since (${report.cancelled.invoices.toLocaleString()})`, value: format.money(report.cancelled.total) },
  ]
  return (
    <Document title="Invoice report">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Text style={styles.title}>Invoice report</Text>
        <Text style={styles.muted}>
          {company.legalName} · {period}
        </Text>
        <View style={styles.totals}>
          {totals.map((total) => (
            <View key={total.label}>
              <Text style={styles.totalLabel}>{total.label}</Text>
              <Text style={styles.totalValue}>{total.value}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.row, styles.head]} fixed>
          {columns.map((column) => (
            <Text key={column.header} style={[styles.cell, { width: column.width, textAlign: column.right ? "right" : "left" }]}>
              {column.header}
            </Text>
          ))}
        </View>
        {report.rows.map((row) => {
          const cells = [
            row.invoiceNumber,
            invoiceTypeLabels[row.type],
            format.date(row.finalizedAt),
            row.customerName,
            row.salesManagerName,
            row.branchName,
            row.paymentMethod ? paymentMethodLabels[row.paymentMethod] : "",
            format.money(row.grandTotal),
          ]
          return (
            <View key={row.id} style={styles.row} wrap={false}>
              {cells.map((cell, index) => (
                <Text key={columns[index].header} style={[styles.cell, { width: columns[index].width, textAlign: columns[index].right ? "right" : "left" }]}>
                  {cell}
                </Text>
              ))}
            </View>
          )
        })}
      </Page>
    </Document>
  )
}
