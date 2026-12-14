import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { formatDateTime } from "@/pages/InternalRequisitions/types"
import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"

import { statusLabels, type StockTransfer } from "./types"

// The printed stock transfer, which travels with the goods. New (the old system had none), so it follows the printed
// GRN's layout and styles, the closest document: the letterhead and an info box at the top, one table row per line
// with the serials sent on it, then the shipments and receipts, and a place to sign for sending and receiving.
// from, to, branch: names (the PDF renders outside the app's data hooks).
export function StockTransferDocument({ transfer, from, to, branch }: { transfer: StockTransfer; from: string; to: string; branch: string }) {
  const infoRows: [string, string][] = [
    ["Date", formatDateTime(transfer.createdAt)],
    ["Transfer No.", transfer.stockTransferNumber],
    ["From", from],
    ["To", to],
    ["Branch", branch],
    ["Status", statusLabels[transfer.status]],
  ]
  const moves = [
    ...transfer.shipments.map((shipment) => `Shipment ${shipment.shipmentNo}: ${formatDateTime(shipment.createdAt)}${shipment.creator ? ` by ${shipment.creator.name}` : ""}`),
    ...transfer.receipts.map((receipt) => `Receipt ${receipt.receiptNo}: ${formatDateTime(receipt.createdAt)}${receipt.creator ? ` by ${receipt.creator.name}` : ""}`),
  ]

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.infoHeader}>
          <View style={styles.header}>
            {/* The letterhead logo, from public/. */}
            <Image src="/document-logo.png" />
            <View style={styles.companyInfo}>
              {company.map((line) => (
                <Text key={line}>{line}</Text>
              ))}
            </View>
          </View>

          <View>
            <Text style={styles.title}>STOCK TRANSFER</Text>
            {infoRows.map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.cell1}>{label}</Text>
                <Text style={styles.cell2}>{value}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.headerCell, styles.col1]}>Item Code</Text>
            <Text style={[styles.headerCell, styles.col2]}>Description</Text>
            <Text style={[styles.headerCell, styles.col3]}>Qty</Text>
            <Text style={[styles.headerCell, styles.col3]}>Sent</Text>
            <Text style={[styles.headerCell, styles.col3]}>Received</Text>
            <Text style={[styles.headerCell, styles.col4]}>Serial Numbers</Text>
          </View>

          {transfer.items.map((item) => (
            <View style={styles.tableRow} wrap={false} key={item.id}>
              <Text style={[styles.tableCell, styles.col1, { textAlign: "left" }]}>{item.product.sku}</Text>
              <Text style={[styles.tableCell, styles.col2, { textAlign: "left" }]}>
                {item.product.title}
                {item.invoice?.invoiceNumber ? `\nSold on ${item.invoice.invoiceNumber}` : ""}
              </Text>
              <Text style={[styles.tableCell, styles.col3]}>{item.quantity}</Text>
              <Text style={[styles.tableCell, styles.col3]}>{item.sentQuantity}</Text>
              <Text style={[styles.tableCell, styles.col3]}>{item.receivedQuantity}</Text>
              <Text style={[styles.tableCell, styles.col4, { textAlign: "left" }]}>
                {item.serialItems.map((unit) => unit.serialItem.serialNumber).join(", ") || "-"}
              </Text>
            </View>
          ))}
        </View>

        {transfer.remarks && <Text style={styles.note}>Remarks: {transfer.remarks}</Text>}
        <Text style={styles.note}>
          Created by: {transfer.creator?.name} on {formatDateTime(transfer.createdAt)}
        </Text>
        {moves.length > 0 && <Text style={{ fontSize: 8 }}>{moves.join("   ")}</Text>}

        <View style={styles.signatures}>
          <Text style={styles.signature}>Sent by ({from})</Text>
          <Text style={styles.signature}>Received by ({to})</Text>
        </View>

        <Text style={styles.footer}>This is a system generated document.</Text>
        <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  )
}

// The printed GRN's styles (GoodsReceivedNoteDocument.tsx), with columns for this table and the signature lines.
const styles = StyleSheet.create({
  page: {
    backgroundColor: "white",
    marginHorizontal: 30,
    fontSize: 12,
    paddingTop: 40,
    paddingBottom: 10,
  },
  header: {
    width: "25%",
    marginBottom: 10,
  },
  companyInfo: {
    fontSize: 9,
    marginTop: 10,
  },
  title: {
    marginBottom: 5,
    fontSize: 15,
  },
  infoHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 10,
    width: "90%",
    marginVertical: 10,
  },
  row: {
    flexDirection: "row",
    padding: 3,
    borderWidth: 1,
    borderColor: "black",
    marginTop: -1,
  },
  cell1: {
    paddingRight: 10,
    fontSize: 9,
  },
  cell2: {
    paddingLeft: 40,
    marginLeft: "auto",
  },
  table: {
    width: "90%",
    borderWidth: 1,
    borderColor: "black",
    borderBottomWidth: 0,
    borderRightWidth: 0,
  },
  tableHeader: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: "black",
    backgroundColor: "#f2f2f2",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: "black",
    marginTop: -1,
  },
  col1: {
    width: "16%",
    textAlign: "center",
  },
  col2: {
    width: "30%",
    textAlign: "center",
  },
  col3: {
    width: "9%",
    textAlign: "center",
  },
  col4: {
    width: "27%",
    textAlign: "center",
  },
  headerCell: {
    borderRightWidth: 1,
    borderColor: "black",
    padding: 6,
    fontSize: 8,
  },
  tableCell: {
    borderRightWidth: 1,
    borderColor: "black",
    padding: 3,
    fontSize: 8,
  },
  note: {
    fontSize: 8,
    marginTop: 5,
    width: "90%",
  },
  signatures: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 40,
    width: "90%",
  },
  signature: {
    width: "40%",
    borderTopWidth: 1,
    borderColor: "black",
    paddingTop: 4,
    fontSize: 8,
    textAlign: "center",
  },
  footer: {
    textAlign: "center",
    fontSize: 8,
    marginTop: 20,
    width: "90%",
  },
  pageNumber: {
    position: "absolute",
    right: 60,
    top: 30,
    fontSize: 9,
    color: "grey",
  },
})
