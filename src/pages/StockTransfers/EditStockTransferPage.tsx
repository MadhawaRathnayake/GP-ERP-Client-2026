import { useNavigate, useParams } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"

import { useStockTransfer, useUpdateStockTransfer } from "./api"
import { StockTransferForm } from "./CreateStockTransferPage"
import { isEditable } from "./types"

export function EditStockTransferPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const transfer = useStockTransfer(id)
  const updateTransfer = useUpdateStockTransfer()
  const back = { to: `/stock-transfers/${id}`, label: "Stock transfer" }

  if (transfer.isPending || transfer.isError || !isEditable(transfer.data.status)) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {transfer.isPending ? (
          <PageLoader />
        ) : transfer.isError ? (
          <QueryError error={transfer.error} />
        ) : (
          // The server refuses the edit too; say why instead of showing a form that can't be saved.
          <p className="text-sm text-muted-foreground">Only a pending or rejected stock transfer can be edited.</p>
        )}
      </div>
    )
  }

  return (
    <StockTransferForm
      title={`Edit stock transfer ${transfer.data.stockTransferNumber}`}
      // Saving a rejected transfer sends it for approval again, and reserves its stock again.
      submitLabel={transfer.data.status === "rejected" ? "Save & resubmit" : "Save changes"}
      back={back}
      pending={updateTransfer.isPending}
      transfer={transfer.data}
      onSubmit={(fields) => updateTransfer.mutate({ id: transfer.data.id, ...fields }, { onSuccess: () => navigate(back.to, { replace: true }) })}
    />
  )
}
