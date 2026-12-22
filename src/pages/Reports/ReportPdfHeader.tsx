import { Image, StyleSheet, Text, View } from "@react-pdf/renderer"
import { company } from "@/app/company"

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
    marginBottom: 10,
    borderBottomWidth: 0.75,
    borderBottomColor: "#999999",
  },
  title: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  company: { color: "#555555", marginTop: 2 },
  details: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2, marginTop: 5 },
  label: { color: "#777777" },
  logo: { height: 34, objectFit: "contain" },
})

export interface ReportPdfDetail {
  label: string
  value: string
}

interface ReportPdfHeaderProps {
  title: string
  details: ReportPdfDetail[]
}

export function ReportPdfHeader({ title, details }: ReportPdfHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.company}>{company.legalName}</Text>
        <View style={styles.details}>
          {details.map((detail) => (
            <Text key={detail.label}>
              <Text style={styles.label}>{detail.label}: </Text>
              {detail.value}
            </Text>
          ))}
        </View>
      </View>
      <Image src="/document-logo.png" style={styles.logo} />
    </View>
  )
}
