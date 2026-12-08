import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { HOME_COUNTRY } from "@/pages/Countries/api"
import { invoiceNumberOf, paymentMethodLabels, type InvoiceCustomer } from "@/pages/Invoices/types"
import { warrantyLabel } from "@/pages/Products/types"

import type { RepairInvoice } from "./types"

// The printed repair invoice: the tax invoice's layout (pages/Invoices/InvoiceDocument.tsx, the old system's
// createTaxInvoicePDF), so customers get the same document. A draft prints as DRAFT INVOICE: it is the customer's price
// before paying (plan D22, no separate quotation). The old service invoice printed the repair received note's items
// under a header of their own, then the service charge; this prints those items, then the spare parts as lines (each
// with its units' serials and warranty, no discounts), then the service charge, and the totals of both.

Font.register({
  family: "TimesNewRoman",
  fonts: [{ src: "/fonts/times-new-roman.ttf" }, { src: "/fonts/times-new-roman-bold.ttf", fontWeight: "bold" }],
})

// Company details and terms, as hard-coded in the old system.
const supplier = {
  tin: "101171507",
  name: "Gunda Power (Pvt) Ltd",
  address: "No.184, Buthgamuwa Road, Rajagiriya, Sri Lanka",
  tel: "0112 805 005 / 0761 399 060 / 0761 399 063",
  email: "info@gundapower.com",
  placeOfSupply: "Buthgamuwa Road, Mahaniyara Junction",
}

const ssclNote =
  "* Social Security Contribution Levy (SSCL) imposed with effective from October 01, 2022, at the rate of 2.5% is included in the price."

const paymentTerms = [
  "* Cheques should be made payable to - Gunda Power (Pvt) Ltd",
  "* Forward scanned copy of direct bank deposit slip to : info@gundapower.com",
  "* For any queries, contact our Accountant via email: info@gundapower.com",
  "* Delayed / Overdue payment will be subject to 3% per month on outstanding balances",
  "* Price of items may change according to International Foreign Currency Exchange Rates",
]

const bankAccounts = [
  "* Gunda Power (Pvt) Ltd. - Pan Asia Banking Corporation PLC - Borella Branch -103111002175",
  "* Gunda Power (Pvt) Ltd. - Bank of Ceylon - Rajagiriya Branch - 0085933705",
  "* Gunda Power (Pvt) Ltd. - Hatton National Bank - Head Office Branch - 003010544539",
  "* Gunda Power (Pvt) Ltd. - Commercial Bank of Ceylon PLC - Corporate Branch - 1000367087",
]
const lastBankAccount = "* Gunda Power (Pvt) Ltd. - Nations Trust Bank - Gothatuwa Branch - 200 770 066 897"

// 1234.5 → "1,234.50"
const formatNumber = (value: number) => value.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")

// "2026-11-04" → "11/04/2026"
const formatDay = (day: string) => {
  const [year, month, date] = day.split("-")
  return `${month}/${date}/${year}`
}

// The old address was one line, with the country's name added unless it's Sri Lanka.
function documentAddress(customer: InvoiceCustomer, countryName: string) {
  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
  return customer.country === HOME_COUNTRY ? address : [address, countryName].filter(Boolean).join(", ")
}

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]
const teens = ["Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"]
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

// The old numberToWords (international format).
function numberToWords(num: number): string {
  if (num === 0) return "Zero"
  if (num < 10) return ones[num]
  if (num < 20) return teens[num - 10]
  if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 !== 0 ? " " + ones[num % 10] : "")
  if (num < 1000) return ones[Math.floor(num / 100)] + " Hundred" + (num % 100 !== 0 ? " " + numberToWords(num % 100) : "")
  if (num < 1000000) {
    return numberToWords(Math.floor(num / 1000)) + " Thousand" + (num % 1000 !== 0 ? " " + numberToWords(num % 1000) : "")
  }
  if (num < 1000000000) {
    return numberToWords(Math.floor(num / 1000000)) + " Million" + (num % 1000000 !== 0 ? " " + numberToWords(num % 1000000) : "")
  }
  return (
    numberToWords(Math.floor(num / 1000000000)) +
    " Billion" +
    (num % 1000000000 !== 0 ? " " + numberToWords(num % 1000000000) : "")
  )
}

function amountInWords(amount: number) {
  let rupees = Math.floor(amount)
  let cents = Math.round((amount - rupees) * 100)
  if (cents >= 100) {
    rupees += 1
    cents = 0
  }
  return cents > 0 ? `${numberToWords(rupees)} Rupees and ${numberToWords(cents)} Cents Only` : `${numberToWords(rupees)} Rupees Only`
}

interface RepairInvoiceDocumentProps {
  invoice: RepairInvoice
  // "11/06/2026": the day it was finalized (a draft: made), in the company timezone.
  invoiceDate: string
  // The customer's country, by name (the PDF renders outside the app's data hooks).
  countryName: string
}

export function RepairInvoiceDocument({ invoice, invoiceDate, countryName }: RepairInvoiceDocumentProps) {
  const { customer, items, repair } = invoice
  const note = repair.repairReceivedNote
  const number = invoiceNumberOf(invoice)
  // The parts and the service charge take the VAT rate from the settings when it's saved, so they share one.
  const vatRate = invoice.serviceTaxRate ?? items[0]?.taxRate ?? 0
  const purchaserTin = customer.tinNumber || customer.vatNumber?.split("-")[0] || "N/A"
  const modeOfPayment = invoice.paymentMethod
    ? `${paymentMethodLabels[invoice.paymentMethod]}${invoice.paymentDetails ? ` (${invoice.paymentDetails})` : ""}`
    : ""

  const summaryRow = (label: string, value: number, bold = false) => (
    <View style={styles.tableRow} wrap={false}>
      <Text style={[styles.tableCell, styles.col5, { textAlign: "left", width: "75%" }]}>{label}</Text>
      <Text style={[styles.tableCell, styles.col7, { borderLeftWidth: 0, textAlign: "right" }, bold ? { fontWeight: "bold" } : {}]}>
        Rs. {formatNumber(value)}
      </Text>
    </View>
  )

  return (
    <Document title={`${number} ${customer.name}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View style={styles.logoSection}>
            {/* The old system's grey letterhead logo, from public/. */}
            <Image src="/invoice-logo.png" />
          </View>
        </View>

        <View style={styles.taxInvoiceHeaderContainer}>
          <Text style={styles.taxInvoiceTitle}>{invoice.status === "draft" ? "DRAFT INVOICE" : "TAX INVOICE"}</Text>
        </View>

        <View style={styles.topRow}>
          <View style={styles.topField}>
            <Text style={styles.label}>
              Date of Invoice: <Text style={styles.value}>{invoiceDate}</Text>
            </Text>
          </View>
          <View style={styles.topField}>
            <Text style={styles.label}>
              Tax Invoice No.: <Text style={styles.value}>{number}</Text>
            </Text>
          </View>
        </View>

        <View style={styles.supplierPurchaserRow}>
          <View style={styles.box}>
            <Text style={styles.boxLabel}>
              Supplier’s TIN: <Text style={styles.boxValue}>{supplier.tin}</Text>
            </Text>
            <Text style={styles.boxValue}>{supplier.name}</Text>
            <Text style={styles.boxValue}>{supplier.address}</Text>
            <Text style={styles.boxValue}>{supplier.tel}</Text>
            <Text style={styles.boxValue}>{supplier.email}</Text>
          </View>
          <View style={styles.box}>
            <Text style={styles.boxLabel}>
              Purchaser’s TIN: <Text style={styles.boxValue}>{purchaserTin}</Text>
            </Text>
            <Text style={styles.boxLabel}>
              Purchaser’s VAT: <Text style={styles.boxValue}>{customer.vatNumber || "N/A"}</Text>
            </Text>
            <Text style={styles.boxValue}>{customer.name}</Text>
            <Text style={styles.boxValue}>{documentAddress(customer, countryName)}</Text>
            <Text style={styles.boxValue}>{customer.phones.join(" / ")}</Text>
            <Text style={styles.boxValue}>{customer.email ?? ""}</Text>
          </View>
        </View>

        <View style={styles.deliverySupplyRow}>
          <View style={styles.topField}>
            <Text style={styles.label}>
              Date of Delivery: <Text style={styles.value}>{formatDay(invoice.dueDate)}</Text>
            </Text>
          </View>
          <View style={styles.topField}>
            <Text style={styles.label}>
              Place of Supply: <Text style={styles.value}>{supplier.placeOfSupply}</Text>
            </Text>
          </View>
        </View>

        <View style={styles.additionalInfo}>
          <Text>Additional Information: </Text>
          <Text style={styles.value}>* Customer Code: {customer.code}</Text>
          <Text style={styles.value}>* Invoice Type: Repair</Text>
          <Text style={styles.value}>* Repair Ref.: {repair.repairNumber}</Text>
          <Text style={styles.value}>* Repair Received Note Ref.: {note.repairReceivedNoteNumber}</Text>
          {note.requesterName && <Text style={styles.value}>* Brought in by: {note.requesterName}</Text>}
          <Text style={styles.value}>{ssclNote}</Text>
        </View>

        {/* The items the customer brought in. */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <View style={[styles.headerCell, styles.col1]}>
              <Text style={{ textAlign: "center" }}>#</Text>
            </View>
            <View style={[styles.headerCell, { width: "53%" }]}>
              <Text style={{ textAlign: "center" }}>Item Repaired</Text>
            </View>
            <View style={[styles.headerCell, { width: "35%", borderRightWidth: 0 }]}>
              <Text style={{ textAlign: "center" }}>Serial Number</Text>
            </View>
          </View>
          {note.items.map((item, index) => (
            <View style={styles.tableRow} wrap={false} key={index}>
              <Text style={[styles.tableCell, styles.col1]}>{index + 1}</Text>
              <Text style={[styles.tableCell, { width: "53%" }]}>{item.model}</Text>
              <Text style={[styles.tableCell, { width: "35%" }]}>{item.serialNumber ?? "-"}</Text>
            </View>
          ))}
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <View style={[styles.headerCell, styles.col1]}>
              <Text style={{ textAlign: "center" }}>Reference</Text>
            </View>
            <View style={[styles.headerCell, styles.col2, { width: "35%" }]}>
              <Text style={{ textAlign: "center" }}>Item Description</Text>
            </View>
            <View style={[styles.headerCell, styles.col3]}>
              <Text style={{ textAlign: "center" }}>Qty.</Text>
            </View>
            <View style={[styles.headerCell, styles.col4, { width: "20%" }]}>
              <Text style={{ textAlign: "center" }}>Unit Price</Text>
            </View>
            <View style={[styles.headerCell, styles.col7, { width: "25%", borderRightWidth: 0 }]}>
              <Text style={{ textAlign: "center" }}>Amount Excluding VAT (Rs.)</Text>
            </View>
          </View>

          {items.map((item, index) => {
            const serials = repair.units.filter((unit) => unit.productId === item.productId).map((unit) => unit.serialNumber)
            return (
              // A line with many serials may run onto the next page.
              <View style={styles.tableRow} wrap={serials.length > 20} key={item.id}>
                <Text style={[styles.tableCell, styles.col1]}>{index + 1}</Text>
                <View style={[styles.tableCell, styles.col2, { width: "35%" }]}>
                  <Text>{item.description}</Text>
                  <Text>{item.product.sku}</Text>
                  {item.warrantyMonths > 0 && (
                    <Text>
                      Warranty Period - {warrantyLabel(item.warrantyMonths)}
                      {item.warrantyEndsAt && ` (until ${item.warrantyEndsAt.split("-").reverse().join("/")})`}
                    </Text>
                  )}
                  {serials.length > 0 && <Text>S/N: {serials.join(", ")}</Text>}
                </View>
                <Text style={[styles.tableCell, styles.col3]}>{item.quantity}</Text>
                <Text style={[styles.tableCell, styles.col4, { width: "20%", textAlign: "right" }]}>{formatNumber(item.unitPrice)}</Text>
                <Text style={[styles.tableCell, styles.col7, { width: "25%", textAlign: "right" }]}>{formatNumber(item.subtotal)}</Text>
              </View>
            )
          })}

          <View style={styles.tableRow} wrap={false}>
            <Text style={[styles.tableCell, styles.col1]}>{items.length + 1}</Text>
            <Text style={[styles.tableCell, styles.col2, { width: "35%" }]}>Service Charge</Text>
            <Text style={[styles.tableCell, styles.col3]}>1</Text>
            <Text style={[styles.tableCell, styles.col4, { width: "20%", textAlign: "right" }]}>{formatNumber(invoice.serviceCharge ?? 0)}</Text>
            <Text style={[styles.tableCell, styles.col7, { width: "25%", textAlign: "right" }]}>{formatNumber(invoice.serviceCharge ?? 0)}</Text>
          </View>

          <View>
            {summaryRow("Total Value of Supply", invoice.subtotal)}
            {summaryRow(`VAT Amount (Total Value of Supply @ ${vatRate}%)`, invoice.taxTotal)}
            {summaryRow("Total Amount including VAT", invoice.grandTotal, true)}
          </View>
        </View>

        <View style={styles.bottomFields}>
          <Text style={styles.bottomField}>
            Total Amount in words: <Text style={{ fontWeight: "bold" }}>{amountInWords(invoice.grandTotal)}</Text>
          </Text>
          <Text style={styles.bottomField}>
            Mode of Payment: <Text style={{ fontWeight: "bold" }}>{modeOfPayment}</Text>
          </Text>
        </View>

        <View style={styles.notes}>
          <View wrap={false}>
            <Text style={styles.h2}>Terms and Conditions: Payment</Text>
            {paymentTerms.map((line) => (
              <Text key={line} style={styles.notesText}>
                {line}
              </Text>
            ))}
          </View>
          <View wrap={false}>
            <Text style={[styles.h2, { marginTop: 10 }]}>Banking Information</Text>
            {bankAccounts.map((line) => (
              <Text key={line} style={styles.notesText}>
                {line}
              </Text>
            ))}
            <Text>{lastBankAccount}</Text>
            <Text style={styles.footer} fixed>
              This is a system generated invoice. Signature is not required.
            </Text>
          </View>
        </View>

        <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  )
}

// The tax invoice's styles (InvoiceDocument.tsx), the old taxInvoiceStyles.
const styles = StyleSheet.create({
  page: {
    backgroundColor: "white",
    marginHorizontal: 30,
    fontSize: 9.5,
    paddingTop: 30,
    paddingBottom: 10,
    fontFamily: "TimesNewRoman",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    width: "90%",
  },
  logoSection: {
    width: "15%",
  },
  taxInvoiceHeaderContainer: {
    width: "90%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    textAlign: "center",
  },
  taxInvoiceTitle: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
    width: "100%",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
    width: "90%",
  },
  topField: {
    width: "48%",
  },
  label: {
    borderWidth: 1,
    borderColor: "black",
    padding: 5,
  },
  value: {
    fontSize: 9,
  },
  supplierPurchaserRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
    width: "90%",
  },
  // The old supplierBox and purchaserBox, which were the same.
  box: {
    width: "48%",
    borderWidth: 1,
    borderColor: "black",
    padding: 5,
  },
  boxLabel: {
    marginBottom: 2,
  },
  boxValue: {
    marginBottom: 2,
  },
  deliverySupplyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    width: "90%",
  },
  additionalInfo: {
    borderWidth: 1,
    borderColor: "black",
    padding: 5,
    marginBottom: 12,
    minHeight: 40,
    width: "90%",
  },
  table: {
    marginBottom: 12,
    width: "90%",
  },
  tableHeader: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    backgroundColor: "#ffffff",
    justifyContent: "space-between",
    borderRightWidth: 1,
    borderRightColor: "black",
    width: "100%",
  },
  headerCell: {
    borderLeftWidth: 1,
    borderColor: "black",
    paddingVertical: 5,
    fontWeight: "bold",
    textTransform: "capitalize",
    overflow: "hidden",
  },
  tableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderTopWidth: 1,
    marginTop: -1,
    borderRightWidth: 1,
    borderRightColor: "black",
    marginLeft: "auto",
    width: "100%",
  },
  tableCell: {
    borderLeftWidth: 1,
    borderColor: "black",
    padding: 3,
  },
  col1: {
    width: "12%",
    textAlign: "center",
  },
  col2: {
    width: "30%",
  },
  col3: {
    width: "8%",
    textAlign: "center",
  },
  col4: {
    width: "15%",
  },
  col5: {
    width: "15%",
  },
  col7: {
    width: "20%",
  },
  bottomFields: {
    width: "90%",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "black",
    padding: 5,
    minHeight: 30,
  },
  bottomField: {
    marginBottom: 3,
  },
  h2: {
    textDecoration: "underline",
    marginBottom: 5,
  },
  notes: {
    fontSize: 8.5,
  },
  notesText: {
    maxWidth: "90%",
  },
  pageNumber: {
    position: "absolute",
    right: 60,
    top: 20,
    fontSize: 9,
    color: "grey",
  },
  footer: {
    marginVertical: 15,
    left: "27%",
  },
})
