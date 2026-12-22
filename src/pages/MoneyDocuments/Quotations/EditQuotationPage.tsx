import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { useQuotation, useSalesManagers, useUpdateQuotation } from "./api"
import { QuotationForm } from "./CreateQuotationPage"
import type { QuotationStatus } from "./types"

export function EditQuotationPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const quotation = useQuotation(id)
  const salesManagers = useSalesManagers()
  const updateQuotation = useUpdateQuotation()

  // The form puts its own back and save buttons in the top bar.
  const showsForm =
    quotation.isSuccess && salesManagers.isSuccess && isEditable(quotation.data.status) && !quotation.data.isDeleted

  return (
    <div className="space-y-4">
      {!showsForm && (
        <TopBarActions>
          <BackButton to={`/quotations/${id}`} label="Quotation" />
        </TopBarActions>
      )}
      {quotation.isPending || salesManagers.isPending ? (
        <PageLoader />
      ) : quotation.isError ? (
        <QueryError error={quotation.error} />
      ) : salesManagers.isError ? (
        <QueryError error={salesManagers.error} />
      ) : !isEditable(quotation.data.status) || quotation.data.isDeleted ? (
        // The server refuses the edit too; say why instead of showing a form that can't be saved.
        <p className="text-sm text-muted-foreground">Only an active or expired quotation that isn't deleted can be edited.</p>
      ) : (
        <QuotationForm
          title={`Edit quotation ${quotation.data.quotationNumber}`}
          submitLabel="Save changes"
          back={{ to: `/quotations/${id}`, label: quotation.data.quotationNumber }}
          pending={updateQuotation.isPending}
          salesManagers={salesManagers.data}
          quotation={quotation.data}
          onSubmit={(changes) =>
            updateQuotation.mutateAsync({ id: quotation.data.id, ...changes }).then(() => navigate(`/quotations/${id}`, { replace: true }))
          }
        />
      )}
    </div>
  )
}

// Expired is only a mark: an expired quotation is edited like an active one.
function isEditable(status: QuotationStatus) {
  return status === "active" || status === "expired"
}
