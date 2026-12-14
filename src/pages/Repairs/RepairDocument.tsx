import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import type { RepairReceivedNote } from "@/pages/RepairReceivedNotes/types"

import { repairCustomerName, type Repair } from "./types"

// The printed repair report: the old system's layout (repairPDF.js): the letterhead and the repair's info with the
// customer box, the item's details, the diagnosis and action, the spare parts, a cancelled box, and places to sign.
// `note` is the full repair received note, for the customer's address and phones; null when the user may not see it.
export function RepairDocument({ repair, note }: { repair: Repair; note: RepairReceivedNote | null }) {
  const head = repair.repairReceivedNote
  const customer = note?.customer
  const customerLines = customer
    ? [
        customer.name,
        `Code: ${customer.code}`,
        [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", "),
        customer.phones.length > 0 ? `Tel: ${customer.phones.join(", ")}` : null,
        `Email: ${customer.email ?? "N/A"}`,
      ]
    : head.isNonGp
      ? [head.customerName, note?.customerAddress, head.customerPhone && `Tel: ${head.customerPhone}`, `Email: ${note?.customerEmail ?? "N/A"}`]
      : [repairCustomerName(repair), head.customer && `Code: ${head.customer.code}`]
  const infoRows: [string, string][] = [
    ["Repair Number", repair.repairNumber],
    // "2026-12-08" as the old DD/MM/YYYY.
    ["Report Date", repair.reportDate.split("-").reverse().join("/")],
    ["RRN No.", head.repairReceivedNoteNumber],
    ["Technician Name", repair.technician.name],
  ]
  const itemRows: [string, string][] = [
    ["Item of Repair", head.items.map((item) => item.model).join(", ") || "N/A"],
    ["Serial Number", head.items.map((item) => item.serialNumber).filter(Boolean).join(", ") || "N/A"],
    ["Old Invoice Number", head.oldInvoiceNumber ?? "N/A"],
  ]
  const types = repair.repairTypes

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

          <View style={styles.info}>
            <Text style={styles.title}>REPAIR REPORT</Text>
            {infoRows.map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.cell1}>{label}</Text>
                <Text style={styles.cell2}>{value}</Text>
              </View>
            ))}
            <View style={styles.customerSection}>
              <Text style={styles.sectionHeader}>Customer Details</Text>
              {customerLines.filter(Boolean).map((line, index) => (
                <Text key={index} style={styles.cell}>
                  {line}
                </Text>
              ))}
            </View>
          </View>
        </View>

        <Text style={[styles.sectionHeader, { marginTop: 10 }]}>Product Details</Text>
        <View style={styles.table}>
          {itemRows.map(([label, value]) => (
            <View key={label} style={styles.tableRow}>
              <Text style={[styles.tableCell, styles.keyCol]}>{label}</Text>
              <Text style={[styles.tableCell, styles.valueCol]}>{value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.sectionBox}>
          <Text style={styles.sectionHeader}>Diagnosis & Action</Text>
          <View style={styles.itemRow}>
            <Text style={styles.itemLabel}>Error Description:</Text>
            <Text style={styles.itemValue}>{repair.errorDescription ?? "N/A"}</Text>
          </View>
          <View style={styles.itemRow}>
            <Text style={styles.itemLabel}>{types.length > 1 ? "Types of Repair:" : "Type of Repair:"}</Text>
            <View style={styles.itemValue}>
              {types.length === 0 && <Text>N/A</Text>}
              {types.length === 1 && <Text>{types[0]}</Text>}
              {types.length > 1 &&
                types.map((type, index) => (
                  <Text key={type}>
                    {index + 1}. {type}
                  </Text>
                ))}
            </View>
          </View>
        </View>

        {repair.parts.length > 0 && (
          <>
            <Text style={[styles.sectionHeader, { marginTop: 15 }]}>Spare Parts Used</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.headerCell, styles.col1]}>#</Text>
                <Text style={[styles.headerCell, styles.col2]}>SKU</Text>
                <Text style={[styles.headerCell, styles.col3]}>Product Name</Text>
                <Text style={[styles.headerCell, styles.col4]}>Serial No.</Text>
                <Text style={[styles.headerCell, styles.col5]}>Quantity</Text>
              </View>
              {repair.parts.map((part) => (
                <View style={styles.tableRow} wrap={false} key={part.id}>
                  <Text style={[styles.tableCell, styles.col1]}>{part.lineNo}</Text>
                  <Text style={[styles.tableCell, styles.col2]}>{part.product.sku}</Text>
                  <Text style={[styles.tableCell, styles.col3]}>{part.product.title}</Text>
                  <Text style={[styles.tableCell, styles.col4]}>{part.units.map((unit) => unit.serialNumber).join(", ") || "N/A"}</Text>
                  <Text style={[styles.tableCell, styles.col5]}>{part.quantity}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {repair.status === "cancelled" && (
          <View style={[styles.sectionBox, styles.cancelled]}>
            <Text style={[styles.sectionHeader, styles.cancelledText]}>Status: CANCELLED</Text>
            {head.cancelReason && <Text style={styles.cancelledText}>Reason: {head.cancelReason}</Text>}
          </View>
        )}

        <View style={styles.footer}>
          {["Completed By:", "Verified By:"].map((title) => (
            <View key={title}>
              <Text style={{ marginBottom: 5 }}>{title}</Text>
              <Text style={styles.signatureItem}>Name: ______________________</Text>
              <Text style={styles.signatureItem}>Signature: ___________________</Text>
              <Text style={styles.signatureItem}>Date: _____/_____/____________</Text>
            </View>
          ))}
        </View>

        <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  )
}

// The old report's styles, with explicit border widths (react-pdf ignores `border: true`).
const styles = StyleSheet.create({
  page: {
    backgroundColor: "white",
    marginHorizontal: 30,
    fontSize: 9,
    paddingTop: 40,
    paddingBottom: 10,
  },
  header: {
    width: "25%",
    marginBottom: 10,
  },
  companyInfo: {
    marginTop: 10,
  },
  info: {
    width: "55%",
  },
  title: {
    marginBottom: 5,
    fontSize: 15,
  },
  infoHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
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
  },
  cell2: {
    paddingLeft: 40,
    marginLeft: "auto",
  },
  customerSection: {
    borderWidth: 1,
    borderColor: "black",
    borderRadius: 3,
    padding: 5,
    marginTop: 10,
  },
  sectionHeader: {
    marginBottom: 3,
    textTransform: "uppercase",
    textDecoration: "underline",
    fontSize: 10,
  },
  cell: {
    paddingVertical: 1,
  },
  sectionBox: {
    width: "90%",
    borderWidth: 1,
    borderColor: "black",
    borderRadius: 3,
    padding: 8,
    marginTop: 10,
  },
  itemRow: {
    flexDirection: "row",
    marginBottom: 3,
  },
  itemLabel: {
    width: "30%",
  },
  itemValue: {
    width: "70%",
  },
  table: {
    width: "90%",
    borderWidth: 1,
    borderColor: "black",
    borderBottomWidth: 0,
    borderRightWidth: 0,
    marginTop: 5,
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
  },
  headerCell: {
    borderRightWidth: 1,
    borderColor: "black",
    padding: 5,
  },
  tableCell: {
    borderRightWidth: 1,
    borderColor: "black",
    padding: 5,
    fontSize: 8,
  },
  keyCol: { width: "35%" },
  valueCol: { width: "65%" },
  col1: { width: "5%", textAlign: "center" },
  col2: { width: "20%", textAlign: "center" },
  col3: { width: "35%", textAlign: "center" },
  col4: { width: "25%", textAlign: "center" },
  col5: { width: "15%", textAlign: "center" },
  cancelled: {
    backgroundColor: "#ffe6e6",
  },
  cancelledText: {
    color: "#cc0000",
  },
  footer: {
    width: "90%",
    marginTop: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureItem: {
    marginBottom: 5,
  },
  pageNumber: {
    position: "absolute",
    right: 60,
    top: 30,
    color: "grey",
  },
})
