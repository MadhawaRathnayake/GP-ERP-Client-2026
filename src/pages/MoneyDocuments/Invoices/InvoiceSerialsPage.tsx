import { useParams } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"

import { useInvoice, useReleaseInvoiceSerial, useScanInvoiceSerial } from "./api"
import { InvoiceUnitsScanner } from "./InvoiceUnitsScanner"
import { invoiceNumberOf } from "./types"

// The warehouse completes a draft on its phone (Zebra TC21): a serial for every unit of the serial-tracked products,
// and any it wants to record for the others.
export function InvoiceSerialsPage() {
  const { id = "" } = useParams()
  const { data: invoice, isPending, isError, error } = useInvoice(id)
  const scan = useScanInvoiceSerial()
  const release = useReleaseInvoiceSerial()

  if (isPending) return <PageLoader />
  if (isError) return <QueryError error={error} />

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopBarActions>
        <BackButton to={`/invoices/${invoice.id}`} label={invoiceNumberOf(invoice)} />
      </TopBarActions>
      <h1 className="text-xl font-semibold">Serial numbers for {invoiceNumberOf(invoice)}</h1>
      <p className="text-sm text-muted-foreground">
        {invoice.customer.code} · {invoice.customer.name}
      </p>
      <InvoiceUnitsScanner
        invoice={invoice}
        documentName="invoice"
        scan={scan.mutateAsync}
        release={(serialItemId) => release.mutate({ id: invoice.id, serialItemId })}
        releasing={release.isPending}
      />
    </div>
  )
}
