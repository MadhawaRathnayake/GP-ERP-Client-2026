import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { invoiceNumberOf } from "@/pages/MoneyDocuments/Invoices/types"
import { useRepairInvoice, useUpdateRepairInvoice } from "./api"
import { RepairInvoiceForm } from "./CreateRepairInvoicePage"

export function EditRepairInvoicePage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const invoice = useRepairInvoice(id)
  const updateInvoice = useUpdateRepairInvoice()

  const back = { to: `/repair-invoices/${id}`, label: "Repair invoice" }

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
          <p className="text-sm text-muted-foreground">Only a draft invoice can be edited.</p>
        )}
      </div>
    )
  }

  const saved = invoice.data

  const note = saved.repair.repairReceivedNote

  return (
    <RepairInvoiceForm
      title={`Edit invoice ${invoiceNumberOf(saved)}`}
      submitLabel="Save changes"
      back={back}
      pending={updateInvoice.isPending}
      isEdit
      job={{
        repairNumber: saved.repair.repairNumber,
        repairReceivedNoteNumber: note.repairReceivedNoteNumber,
        isNonGp: note.isNonGp,
        typedCustomer: note.isNonGp ? { name: note.customerName, phone: note.customerPhone } : null,
        items: note.items,
      }}
      initial={{
        customerId: saved.customerId,
        paymentMethod: saved.paymentMethod ?? "",
        paymentDetails: saved.paymentDetails ?? "",
        dueDate: saved.dueDate,
        notes: saved.notes ?? "",
        serviceCharge: (saved.serviceCharge ?? 0).toFixed(2),
        lines: saved.items.map((item) => ({
          productId: item.productId,
          sku: item.product.sku,
          title: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice.toFixed(2),
        })),
      }}
      onSubmit={(fields) => updateInvoice.mutate({ id: saved.id, ...fields }, { onSuccess: () => navigate(back.to, { replace: true }) })}
    />
  )
}
