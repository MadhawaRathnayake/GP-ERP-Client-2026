import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { localDay, type Troubleshoot } from "./types"

// The troubleshooting procedures form (TS form) sent to the manufacturer: the old system's trsfPDF.js. Each value is
// printed over the blank form's picture (public/after-sales/ts-form-*.png, A4 at twice the size) where its box is, so
// the positions below are points on an A4 page, measured against that picture.
// Everything sits in one full-page view, like the old system: the picture placed straight on the page is pushed onto
// a page of its own.
export function TroubleshootDocument({ troubleshoot: ts }: { troubleshoot: Troubleshoot }) {
  const cells = ts.batteryCellVoltages
  return (
    <Document title={`${ts.troubleshootNumber} troubleshooting procedures`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.sheet}>
          <Image src="/after-sales/ts-form-1.png" style={styles.background} />
          <Text style={[styles.number, { top: 72, left: 190 }]}>/ Troubleshoot Number ({ts.troubleshootNumber})</Text>

          <At top={123} left={60}>{localDay(ts.reportedAt)}</At>
          <At top={123} left={183}>{ts.installationDate}</At>
          <At top={123} left={280} width={110} center>{ts.installerName}</At>
          <At top={123} left={427} width={130}>{ts.distributorName}</At>

          <At top={167} left={30} width={120}>{ts.model}</At>
          <At top={167} left={160}>{ts.serialNumber}</At>
          <At top={167} left={295}>{ts.oldInvoiceNumber ?? (ts.isNonGp ? "Non-GP" : "")}</At>
          <At top={167} left={420} width={150} center>{ts.errorDisplay ?? ts.errorCode}</At>

          <At top={204} left={60}>{ts.country}</At>
          <At top={204} left={190}>{ts.city}</At>
          <At top={204} left={320}>{ts.softwareVersion}</At>
          <At top={204} left={465}>{ts.gridStandard}</At>

          <At top={240} left={149}>{ts.errorCode}</At>
          <At top={240} left={405} width={165}>{ts.errorMessage}</At>

          {ts.ledPower && <Tick top={253} left={240} />}
          {ts.ledOperation && <Tick top={271} left={240} />}
          {ts.ledAlarm && <Tick top={290} left={240} />}
          {ts.displayOn === true && <Tick top={272} left={464} />}
          {ts.displayOn === false && <Tick top={272} left={511} />}

          <At top={311} left={235}>{ts.acVoltageL1}</At>
          <At top={328} left={235}>{ts.acVoltageL2}</At>
          <At top={346} left={235}>{ts.acVoltageL3}</At>
          <At top={363} left={235}>{ts.acVoltageNPe}</At>

          {ts.gridPhase === "single" && <Tick top={308} left={468} />}
          {ts.gridPhase === "three" && <Tick top={308} left={543} />}
          {ts.gridSystem === "TT" && <Tick top={326} left={468} />}
          {ts.gridSystem === "TN" && <Tick top={326} left={543} />}
          {ts.gridSystem === "IT" && <Tick top={342} left={468} />}

          <At top={380} left={235}>{ts.pvVoltageDc1}</At>
          <At top={397} left={235}>{ts.pvVoltageDc2}</At>
          <At top={414} left={235}>{ts.pvVoltageDc3}</At>
          <At top={432} left={235}>{ts.pvVoltageDc4}</At>

          {/* The form has no battery box: printed in the empty space under the table, only when measured. */}
          {(ts.batteryVoltage || cells.length > 0) && (
            <View style={styles.battery}>
              <View style={styles.batteryRow}>
                <Text style={styles.batteryTitle}>Battery Voltage:</Text>
                <View style={styles.batteryBox}>
                  <Text style={styles.value}>{ts.batteryVoltage ?? ""}</Text>
                </View>
              </View>
              {cells.length > 0 && (
                <View>
                  <Text style={[styles.batteryTitle, { marginBottom: 8 }]}>Faulty Cell Voltages</Text>
                  <View style={styles.cells}>
                    {cells.map((cell, index) => (
                      <View key={index} style={styles.cell}>
                        <Text style={styles.cellLabel}>Cell {cell.cell}:</Text>
                        <View style={styles.cellBox}>
                          <Text style={[styles.value, { fontSize: 9 }]}>{cell.voltage}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <View style={styles.sheet}>
          <Image src="/after-sales/ts-form-2.png" style={styles.background} />
          <View style={styles.comments}>
            {ts.installerComments.map((comment, index) => (
              <Text key={index} style={{ marginTop: 15 }}>
                {index + 1}. {comment}
              </Text>
            ))}
          </View>
          <At top={457} left={125}>{ts.technicianName}</At>
          <At top={481} left={125}>{ts.technicianPhone}</At>
          <At top={506} left={125}>{ts.technicianEmail}</At>
        </View>
      </Page>
    </Document>
  )
}

interface AtProps {
  top: number
  left: number
  // A box narrower than the rest of the line: the value wraps inside it.
  width?: number
  center?: boolean
  children: string | null
}

// A value written into the form's box at (top, left).
function At({ top, left, width, center, children }: AtProps) {
  return <Text style={[styles.value, { position: "absolute", top, left, width, textAlign: center ? "center" : "left" }]}>{children ?? ""}</Text>
}

// A tick in the form's checkbox at (top, left).
function Tick({ top, left }: { top: number; left: number }) {
  return <Image src="/after-sales/ts-form-check.png" style={{ position: "absolute", top, left, width: 10, height: 15 }} />
}

const BLUE = "#3366CC"

const styles = StyleSheet.create({
  page: { backgroundColor: "white" },
  sheet: { position: "relative", width: "100%", height: "100%" },
  background: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  number: { position: "absolute", fontSize: 10, color: "#000000" },
  // Filled-in values are blue, like ink on the paper form.
  value: { fontSize: 9, color: BLUE },
  battery: { position: "absolute", top: 565, left: 40, width: 530 },
  batteryRow: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  batteryTitle: { fontSize: 12, fontFamily: "Helvetica-Bold", color: "#000000", marginRight: 8 },
  batteryBox: { borderWidth: 1, borderColor: "#000000", width: 100, height: 20, paddingHorizontal: 6, justifyContent: "center" },
  cells: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "16%", flexDirection: "row", alignItems: "center", marginBottom: 8, paddingRight: 4 },
  cellLabel: { fontSize: 9, fontFamily: "Helvetica-Bold", color: "#000000", marginRight: 3 },
  cellBox: { borderWidth: 1, borderColor: "#000000", width: 36, height: 14, paddingHorizontal: 2, justifyContent: "center", alignItems: "center" },
  comments: { position: "absolute", top: 75, left: 40, width: 530, fontSize: 11, color: BLUE },
})
