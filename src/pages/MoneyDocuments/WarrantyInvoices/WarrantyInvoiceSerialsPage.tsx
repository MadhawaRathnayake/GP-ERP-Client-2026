import { useParams } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { InvoiceUnitsScanner } from "@/pages/MoneyDocuments/Invoices/InvoiceUnitsScanner"
import { invoiceNumberOf } from "@/pages/MoneyDocuments/Invoices/types"

import { useReleaseWarrantyInvoiceSerial, useScanWarrantyInvoiceSerial, useWarrantyInvoice } from "./api"

// The warehouse scans the replacement units on its phone (Zebra TC21), as on a sales invoice.
export function WarrantyInvoiceSerialsPage() {
  const { id = "" } = useParams()
  const { data: invoice, isPending, isError, error } = useWarrantyInvoice(id)
  const scan = useScanWarrantyInvoiceSerial()
  const release = useReleaseWarrantyInvoiceSerial()

  if (isPending) return <PageLoader />
  if (isError) return <QueryError error={error} />

  const number = invoiceNumberOf(invoice)
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopBarActions>
        <BackButton to={`/warranty-invoices/${invoice.id}`} label={number} />
      </TopBarActions>
      <h1 className="text-xl font-semibold">Replacement units for {number}</h1>
      <p className="text-sm text-muted-foreground">
        {invoice.warrantyClaim.troubleshootNumber} · {invoice.customer.name}
      </p>
      <InvoiceUnitsScanner
        invoice={invoice}
        documentName="warranty invoice"
        scan={scan.mutateAsync}
        release={(serialItemId) => release.mutate({ id: invoice.id, serialItemId })}
        releasing={release.isPending}
      />
    </div>
  )
}
