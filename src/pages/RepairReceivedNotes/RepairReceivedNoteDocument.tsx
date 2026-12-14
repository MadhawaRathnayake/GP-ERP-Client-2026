import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { formatDateTime } from "@/pages/InternalRequisitions/types"
import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"

import type { RepairReceivedNote } from "./types"

// The printed repair received note the customer gets for their item: the old system's layout
// (repairReceivedNotePdf.js): the letterhead and the note's info with the customer box, one table row per item, the
// initial observations, the terms and a place to sign.
export function RepairReceivedNoteDocument({ note }: { note: RepairReceivedNote }) {
  const { customer } = note
  const customerLines = customer
    ? [
        customer.name,
        [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", "),
        customer.phones.join(", "),
        customer.email,
      ]
    : [note.customerName, note.customerAddress, note.customerPhone, note.customerEmail]
  // Someone other than the customer brought it in.
  const requesterLines = note.requesterName ? [note.requesterName, note.requesterAddress, note.requesterPhone, note.requesterNote] : []
  const infoRows: [string, string][] = [
    ["Date Received", formatDateTime(note.receivedAt)],
    ["RRN No #", note.repairReceivedNoteNumber],
    ["Received By (Technician)", note.receivedBy.name],
    ...(note.oldInvoiceNumber ? [["Invoice No", note.oldInvoiceNumber] as [string, string]] : []),
  ]
  const observations = note.initialObservations?.split("\n").filter((line) => line.trim()) ?? []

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
            <Text style={styles.title}>REPAIR RECEIVED NOTE</Text>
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
            {requesterLines.length > 0 && (
              <View style={styles.customerSection}>
                <Text style={styles.sectionHeader}>Brought In By</Text>
                {requesterLines.filter(Boolean).map((line, index) => (
                  <Text key={index} style={styles.cell}>
                    {line}
                  </Text>
                ))}
              </View>
            )}
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.headerCell, styles.col1]}>#</Text>
            <Text style={[styles.headerCell, styles.col2]}>SKU</Text>
            <Text style={[styles.headerCell, styles.col3]}>Model</Text>
            <Text style={[styles.headerCell, styles.col4]}>Category</Text>
            <Text style={[styles.headerCell, styles.col5]}>Serial No.</Text>
            <Text style={[styles.headerCell, styles.col6]}>Accessories</Text>
          </View>
          {note.items.map((item) => (
            <View style={styles.tableRow} wrap={false} key={item.id}>
              <Text style={[styles.tableCell, styles.col1]}>{item.lineNo}</Text>
              <Text style={[styles.tableCell, styles.col2]}>{item.product?.sku ?? "N/A"}</Text>
              <Text style={[styles.tableCell, styles.col3]}>{item.model}</Text>
              <Text style={[styles.tableCell, styles.col4]}>{item.category ?? "N/A"}</Text>
              <Text style={[styles.tableCell, styles.col5]}>{item.serialNumber ?? "N/A"}</Text>
              <Text style={[styles.tableCell, styles.col6]}>{item.accessoriesReceived ?? "N/A"}</Text>
            </View>
          ))}
        </View>

        {observations.length > 0 && (
          <View style={styles.observations}>
            <Text style={styles.sectionHeader}>Initial Observations</Text>
            {observations.map((line, index) => (
              <Text key={index}>* {line}</Text>
            ))}
          </View>
        )}

        <Text style={[styles.sectionHeader, { marginTop: 20 }]}>Terms & Conditions</Text>
        <View style={styles.conditions}>
          <Text>* Items are accepted for repair under standard service terms.</Text>
          <Text>* The company is not liable for any data loss during repairs.</Text>
          <Text>* Unclaimed items after 30 days from completion date may be subjected to disposal.</Text>
        </View>

        <View style={styles.footer}>
          <Text style={{ marginBottom: 5 }}>Received By:</Text>
          <Text style={styles.signatureItem}>Name: ______________________</Text>
          <Text style={styles.signatureItem}>Signature: ___________________</Text>
          <Text style={styles.signatureItem}>Date: _____/_____/____________</Text>
        </View>

        <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  )
}

// The old note's styles, with explicit border widths (react-pdf ignores `border: true`).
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
    paddingLeft: 20,
    marginLeft: "auto",
  },
  customerSection: {
    borderWidth: 1,
    borderColor: "black",
    borderRadius: 3,
    padding: 3,
    marginTop: 10,
  },
  sectionHeader: {
    marginBottom: 3,
    textTransform: "uppercase",
    textDecoration: "underline",
  },
  cell: {
    paddingVertical: 1,
  },
  table: {
    width: "90%",
    borderWidth: 1,
    borderColor: "black",
    borderBottomWidth: 0,
    borderRightWidth: 0,
    marginTop: 10,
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
  col1: { width: "5%", textAlign: "center" },
  col2: { width: "18%", textAlign: "center" },
  col3: { width: "20%", textAlign: "center" },
  col4: { width: "18%", textAlign: "center" },
  col5: { width: "17%", textAlign: "center" },
  col6: { width: "22%", textAlign: "center" },
  headerCell: {
    borderRightWidth: 1,
    borderColor: "black",
    padding: 6,
  },
  tableCell: {
    borderRightWidth: 1,
    borderColor: "black",
    padding: 3,
  },
  observations: {
    marginTop: 10,
    width: "90%",
  },
  conditions: {
    fontSize: 8,
    width: "90%",
  },
  footer: {
    width: "90%",
    marginTop: 20,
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
