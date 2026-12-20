import { useNavigate, useParams } from "react-router-dom"
import { useSettings } from "@/app/settings"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { invoiceNumberOf } from "@/pages/MoneyDocuments/Invoices/types"
import { useUpdateWarrantyInvoice, useWarrantyInvoice } from "./api"
import { WarrantyInvoiceForm } from "./CreateWarrantyInvoicePage"
import { dayIn } from "./types"

export function EditWarrantyInvoicePage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { data: settings } = useSettings()
  const invoice = useWarrantyInvoice(id)
  const updateInvoice = useUpdateWarrantyInvoice()

  const back = { to: `/warranty-invoices/${id}`, label: "Warranty invoice" }

  if (invoice.isPending || invoice.isError || invoice.data.status !== "draft") {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {invoice.isPending ? (
          <PageLoader />
        ) : invoice.isError ? (
          <QueryError error={invoice.error} />
        ) : (
          // The server refuses the edit too; say why instead of showing a form that can't be saved.
          <p className="text-sm text-muted-foreground">Only a draft warranty invoice can be edited: undo its confirmation first.</p>
        )}
      </div>
    )
  }

  const saved = invoice.data

  const claim = saved.warrantyClaim

  return (
    <WarrantyInvoiceForm
      title={`Edit warranty invoice ${invoiceNumberOf(saved)}`}
      submitLabel="Save changes"
      back={back}
      pending={updateInvoice.isPending}
      isEdit
      claim={{
        troubleshootNumber: claim.troubleshootNumber,
        isNonGp: claim.isNonGp,
        // A GP claim's customer is fixed; a non-GP claim's was picked and can be changed.
        customer: claim.isNonGp ? null : saved.customer,
        typedCustomer: claim.isNonGp ? { name: claim.customerName, phone: null, email: null } : null,
        model: claim.model,
        serialNumber: claim.serialNumber,
        oldInvoiceNumber: saved.oldInvoiceNumber,
        soldOn: claim.oldInvoiceFinalizedAt && dayIn(claim.oldInvoiceFinalizedAt, settings?.timezone),
        faultyWarrantyEndsAt: claim.faultyWarrantyEndsAt,
      }}
      initial={{
        customerId: saved.customerId,
        paymentMethod: saved.paymentMethod ?? "",
        paymentDetails: saved.paymentDetails ?? "",
        dueDate: saved.dueDate,
        notes: saved.notes ?? "",
        fee: saved.serviceCharge === null ? "" : saved.serviceCharge.toFixed(2),
        // A 0 rate means the VAT was left off; no fee keeps the default (added) for a fee typed now.
        addVat: saved.serviceTaxRate !== 0,
        lines: saved.items.map((item) => ({
          productId: item.productId,
          sku: item.product.sku,
          title: item.description,
          scanned: saved.serialPicks.filter((pick) => pick.productId === item.productId).length,
          quantity: String(item.quantity),
          choice: item.warrantyChoice ?? "",
          months: item.warrantyChoice === "other" ? String(item.warrantyMonths) : "",
          reason: item.warrantyReason ?? "",
        })),
        faultyUnitReceived: claim.faultyUnitReceived,
        letterReceived: claim.letterReceived,
      }}
      onSubmit={({ lines, fee, addVat, ...fields }, changed) =>
        updateInvoice.mutate(
          { id: saved.id, ...fields, ...(changed.lines && { lines }), ...(changed.fee && { fee, addVat }) },
          { onSuccess: () => navigate(back.to, { replace: true }) },
        )
      }
    />
  )
}
