import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import type { DeliveryNote } from "./types"
import { company } from "@/app/company"

// The warranty card of a delivered note, ported from the old system's PDF (GP-System-Client/src/components/
// deliveryNotes/WarrentyCardPdf.js). Keep the layout, styles and wording as they are there. Differences, because the
// data differs: a line is on the card when its warranty is over 0 months (the old one also listed inverters with no
// warranty, by category, which the new lines don't carry); the old "Warranty Serial No" was a random number made at
// each download, here it is the delivery note's number, so a card can be traced; the period is worded from the line's
// months; a unit's accessories print as "(<accessory> Serial: <serial>)", the old "(WiFi Stick Serial: …)". The old
// "one-to-one replacement" and Suntree cable notes depended on product categories and are left out.

// "24" months → "2 years", "18" → "18 months".
function periodText(months: number) {
  if (months % 12 !== 0) return `${months} months`
  const years = months / 12
  return years === 1 ? "1 year" : `${years} years`
}

// The page passes "" for the company's own country (useAddressCountry).
function documentAddress(customer: DeliveryNote["invoice"]["customer"], countryName: string) {
  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
  return [address, countryName].filter(Boolean).join(", ")
}

interface WarrantyCardDocumentProps {
  note: DeliveryNote
  // "16-11-2026": the invoice's date, in the company's timezone.
  invoiceDate: string
  countryName: string
}

export function WarrantyCardDocument({ note, invoiceDate, countryName }: WarrantyCardDocumentProps) {
  const { invoice } = note
  const { customer } = invoice
  const lines = invoice.items.filter((item) => item.warrantyMonths > 0)

  return (
    <Document title={`${customer.name} Warranty Card`}>
      <Page size="A4" style={styles.page}>
        <View>
          <View style={styles.logo}>
            <Image src="/document-logo.png" />
          </View>
          <View style={styles.header}>
            <Text style={styles.headerpart1}>WARRANTY</Text>
            <Text style={styles.headerpart2}>CERTIFICATE</Text>
          </View>
          <View style={{ width: "100%", flexDirection: "row" }}>
            <View style={styles.middleBody}>
              <Text style={styles.data}>Warranty Serial No : {note.deliveryNoteNumber}</Text>
              <Text style={styles.data}>Customer&apos;s Name : {customer.name}</Text>
              <Text style={styles.data}>Customer&apos;s Address: {documentAddress(customer, countryName)}</Text>
              <Text style={styles.data}>Invoice No : {invoice.invoiceNumber ?? ""}</Text>
              <Text style={styles.data}>Invoice Date : {invoiceDate}</Text>
            </View>
            <View style={{ width: "35%" }}>
              <View style={styles.marginTop}>
                <Text style={styles.footerInfo}>{company.distributorName}</Text>
              </View>
              <Text style={styles.footerInfo}>
                {company.street} {company.city}, {company.country}
              </Text>
              <Text style={styles.footerInfo}>Tel: {company.phones}</Text>
              <Text style={styles.footerInfo}>{company.email}</Text>
              <Text style={styles.footerInfo}>{company.website}</Text>
            </View>
          </View>
          {lines.map((item) => {
            const picks = invoice.serialPicks.filter((pick) => pick.productId === item.productId)
            return (
              <View key={item.lineNo} style={styles.productData}>
                <Text style={{ marginBottom: 15 }}>Product Name: {item.description} </Text>
                {picks.length > 0 && (
                  <View>
                    <Text style={{ marginBottom: 15 }}>Serial Numbers: </Text>
                    <View style={{ width: "100%", flexDirection: "row", flexWrap: "wrap", marginBottom: 15 }}>
                      {picks.map(({ serialItem }) => (
                        <View key={serialItem.id} style={styles.flexBox}>
                          <Text style={{ marginRight: 20 }}>
                            {serialItem.serialNumber}{" "}
                            {serialItem.accessories
                              .map((accessory) => `(${accessory.accessory.name} Serial: ${accessory.serialNumber})`)
                              .join(" | ")}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
                <Text>Warranty Period - {periodText(item.warrantyMonths)}</Text>
              </View>
            )
          })}
          <View wrap={false}>
            <Text style={styles.h2}>Terms and Conditions: Warranty</Text>
            <Text style={styles.notesText}>* Warranty covers manufacturing defects only.</Text>
            <Text style={styles.notesText}>* Invoice / Warranty card must be produced for warranty claims.</Text>
            <Text style={styles.notesText}>
              * For warranty claims, contact {company.legalName} on {company.warrantyPhones}
            </Text>
            <Text style={styles.notesText}>* Good sold are not refundable / returned or exchangeable under any circumstances.</Text>
            <Text style={styles.notesText}>
              * Wear and Tear on wiring, scratches, stains, etc..that do not affect the function of goods, wiring &amp; other
              accessories on equipment cannot be claimed under warranty.
            </Text>
            <Text style={styles.notesText}>
              * Natural perils, misuse of equipment, burnt marks, repairs made by 3rd party other than {company.legalName}. and
              any tampering or misuse of equipment renders the warranty void.
            </Text>
            <Text style={styles.notesText}>
              * Installers and End Consumers are advised to insure the Solar System under &quot;General Insurance Policy&quot;, as
              under no circumstances will {company.legalName} be liable for consequential, special, direct/indirect, incidental,
              punitive damages, losses or expenses occurred in any such situations.
            </Text>
            <Text style={styles.notesText}>
              * Anyone installing batteries that are not compatible with off grid inverters will take the risk of warranty not
              being honored by the manufacturer company. Similarly we {company.name} will also not issue replacements if
              Manufacturer does not advice us to offer this.
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  )
}

// Same names and values as the old WarrentyCardPdf.js styles; its `border: true` and `borderBottom: true` drew nothing
// in the old react-pdf, so they are left out.
const styles = StyleSheet.create({
  page: {
    backgroundColor: "white",
    paddingHorizontal: 30,
    paddingBottom: 10,
    width: "100%",
    alignItems: "center",
  },
  h2: {
    textDecoration: "underline",
    marginBottom: 5,
    fontSize: 8,
    marginTop: 8,
  },
  notesText: {
    fontSize: 8,
  },
  data: {
    marginTop: 4,
  },
  marginTop: {
    marginTop: 8,
  },
  productData: {
    marginTop: 4,
    fontSize: 10,
    padding: 4,
  },
  flexBox: {
    flexDirection: "row",
    paddingTop: 3,
    paddingBottom: 3,
  },
  footerInfo: {
    fontSize: 8,
    marginTop: 3,
  },
  header: {
    alignItems: "center",
  },
  logo: {
    width: "25%",
    marginTop: 20,
    marginBottom: 20,
  },
  headerpart1: {
    fontSize: 26,
  },
  headerpart2: {
    fontSize: 18,
    marginTop: 3,
    marginBottom: 4,
  },
  middleBody: {
    fontSize: 8,
    textAlign: "justify",
    marginBottom: 4,
    marginTop: 4,
    marginRight: 20,
    width: "65%",
  },
})
