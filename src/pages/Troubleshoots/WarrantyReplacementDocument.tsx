import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import { localDay, type Troubleshoot } from "./types"
import { company } from "@/app/company"

// The manufacturer's "Request for Warranty Replacement" (the old system's warrantyReplacementPDF.js), sent once the
// replacement is approved. Each value is printed over the blank form's picture (public/after-sales/warranty-form-*.png)
// where its box is; the page is the picture's size, so the positions below are its pixels.
// Everything sits in one full-page view, like the old system: the picture placed straight on the page is pushed onto
// a page of its own.
// The office line, as on the letterhead and the replacement email's signature.
const OFFICE_PHONE = "+94 112 805 005"

interface WarrantyReplacementDocumentProps {
  troubleshoot: Troubleshoot
  // The ordering contact the manufacturer replies to: the person preparing the form.
  contact: { name: string; email: string }
}

export function WarrantyReplacementDocument({ troubleshoot: ts, contact }: WarrantyReplacementDocumentProps) {
  return (
    <Document title={`${ts.troubleshootNumber} warranty replacement`}>
      <Page size={PAGE} style={styles.page}>
        <View style={styles.sheet}>
          <Image src="/after-sales/warranty-form-1.png" style={styles.background} />
          <At top={180} left={1040}>{localDay(ts.reportedAt)}</At>
          <At top={303} left={285}>{ts.installerName}</At>
          <At top={303} left={630}>{ts.country}</At>
          <At top={303} left={905}>{ts.city}</At>
          <At top={330} left={330}>{ts.oldInvoiceNumber && `Sold by ${company.name} – Invoice No – ${ts.oldInvoiceNumber}`}</At>
          <At top={403} left={275} small>{ts.model}</At>
          <At top={403} left={580}>{ts.serialNumber}</At>
          <At top={403} left={940}>{ts.installationDate}</At>
          {ts.dcInsulationOk === true && <Tick top={432} left={280} />}
          {ts.dcInsulationOk === false && <Tick top={432} left={390} />}
          <At top={428} left={580}>{ts.softwareVersion}</At>
          <At top={428} left={970}>01</At>
          <At top={505} left={255}>{ts.errorCode}</At>
          <At top={505} left={655} small>{ts.errorMessage}</At>
          {/* Each LED is ticked On or Off: the form has no "not checked". */}
          <Tick top={527} left={ts.ledPower ? 378 : 475} />
          <Tick top={551} left={ts.ledOperation ? 378 : 475} />
          <Tick top={568} left={ts.ledAlarm ? 378 : 475} />
          {ts.displayOn === true && <Tick top={552} left={705} />}
          {ts.displayOn === false && <Tick top={552} left={800} />}
          <At top={621} left={295} small>{ts.acVoltageL1}</At>
          <At top={621} left={410} small>{ts.acVoltageL2}</At>
          <At top={657} left={295} small>{ts.acVoltageL3}</At>
          <At top={657} left={410} small>{ts.acVoltageNPe}</At>
          {ts.gridPhase === "single" && <Tick top={621} left={758} />}
          {ts.gridPhase === "three" && <Tick top={621} left={895} />}
          {ts.gridSystem === "TT" && <Tick top={661} left={750} />}
          {ts.gridSystem === "TN" && <Tick top={661} left={895} />}
          {ts.gridSystem === "IT" && <Tick top={661} left={1040} />}
          <At top={723} left={290} small>{ts.pvVoltageDc1}</At>
          <At top={723} left={410} small>{ts.pvVoltageDc2}</At>
          <At top={763} left={290} small>{ts.pvVoltageDc3}</At>
          <At top={763} left={410} small>{ts.pvVoltageDc4}</At>
        </View>
      </Page>
      <Page size={PAGE} style={styles.page}>
        <View style={styles.sheet}>
          <Image src="/after-sales/warranty-form-2.png" style={styles.background} />
          {ts.installerComments.map((comment, index) => (
            <At key={index} top={118 + index * 22.5} left={254}>
              {comment}
            </At>
          ))}
          <At top={318} left={285}>{contact.name}</At>
          <At top={340} left={285}>{contact.email}</At>
          <At top={365} left={285}>{OFFICE_PHONE}</At>
        </View>
      </Page>
    </Document>
  )
}

const PAGE = { width: 1190, height: 920 }

// A value written into the form's box at (top, left); `small` for the narrow boxes.
function At({ top, left, small, children }: { top: number; left: number; small?: boolean; children: string | null }) {
  return <Text style={[styles.value, { top, left, fontSize: small ? 12 : 16 }]}>{children ?? ""}</Text>
}

// A tick in the form's checkbox at (top, left).
function Tick({ top, left }: { top: number; left: number }) {
  return <Image src="/after-sales/warranty-form-check.png" style={{ position: "absolute", top, left, width: 15, height: 15 }} />
}

const styles = StyleSheet.create({
  page: { backgroundColor: "white" },
  sheet: { position: "relative", width: "100%", height: "100%" },
  background: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  value: { position: "absolute", color: "#000000" },
})
