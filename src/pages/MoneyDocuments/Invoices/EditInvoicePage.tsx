import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { useInvoice, useUpdateInvoice } from "./api"
import { InvoiceForm } from "./CreateInvoicePage"

export function EditInvoicePage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const invoice = useInvoice(id)
  const updateInvoice = useUpdateInvoice()

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to={`/invoices/${id}`} label="Invoice" />
      </TopBarActions>
      {invoice.isPending ? (
        <PageLoader />
      ) : invoice.isError ? (
        <QueryError error={invoice.error} />
      ) : invoice.data.status !== "draft" && invoice.data.status !== "prepared" ? (
        // The server refuses the edit too; say why instead of showing a form that can't be saved.
        <p className="text-sm text-muted-foreground">Only a draft invoice can be edited.</p>
      ) : (
        <>
          {invoice.data.serialPicks.length > 0 && (
            <p className="text-sm text-muted-foreground">
              The warehouse has scanned {invoice.data.serialPicks.length} serial number(s). Removing a serial-numbered line,
              or lowering its quantity below what is scanned, takes its scanned units off; they are scanned again.
            </p>
          )}
          <InvoiceForm
            title={`Edit draft invoice ${invoice.data.draftNumber}`}
            submitLabel="Save changes"
            pending={updateInvoice.isPending}
            header={invoice.data}
            quoted={invoice.data.quotation}
            lines={invoice.data.items}
            invoice={invoice.data}
            onSubmit={(fields) =>
              updateInvoice.mutateAsync({ id: invoice.data.id, ...fields }).then(() => navigate(`/invoices/${id}`, { replace: true }))
            }
          />
        </>
      )}
    </div>
  )
}
