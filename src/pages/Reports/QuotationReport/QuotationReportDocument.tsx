import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import { ReportPdfHeader, type ReportPdfDetail } from "@/pages/Reports/ReportPdfHeader"
import { quotationStatusLabels, type QuotationReport } from "./types"

const columns = [
  { header: "Quotation No.", width: "14%" },
  { header: "Date", width: "9%" },
  { header: "Customer", width: "21%" },
  { header: "Sales person", width: "12%" },
  { header: "Branch", width: "10%" },
  { header: "Status", width: "12%" },
  { header: "Valid until", width: "9%" },
  { header: "Total", width: "13%", right: true },
]

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: "Helvetica" },
  totals: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginVertical: 10 },
  totalLabel: { color: "#555555" },
  totalValue: { fontSize: 10, fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#cccccc", paddingVertical: 3 },
  head: { fontFamily: "Helvetica-Bold", backgroundColor: "#eeeeee" },
  cell: { paddingHorizontal: 3 },
})

interface QuotationReportDocumentProps {
  report: QuotationReport
  totals: { label: string; value: string }[]
  details: ReportPdfDetail[]
  format: { money: (value: number) => string; date: (iso: string) => string }
}

export function QuotationReportDocument({ report, totals, details, format }: QuotationReportDocumentProps) {
  return (
    <Document title="Quotation report">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <ReportPdfHeader title="Quotation report" details={details} />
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
            row.quotationNumber,
            format.date(row.quotationDate),
            row.customerName,
            row.salesManagerName,
            row.branchName,
            quotationStatusLabels[row.status],
            row.validUntil ? format.date(row.validUntil) : "",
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
