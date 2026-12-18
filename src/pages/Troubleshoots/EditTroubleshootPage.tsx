import { useNavigate, useParams } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"

import { useTroubleshoot, useUpdateTroubleshoot } from "./api"
import { TroubleshootForm } from "./CreateTroubleshootPage"
import { allows, liveInvoiceOf } from "./types"

export function EditTroubleshootPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const troubleshoot = useTroubleshoot(id)
  const updateTroubleshoot = useUpdateTroubleshoot()
  const back = { to: `/troubleshoots/${id}`, label: "Troubleshoot" }

  if (troubleshoot.isPending || troubleshoot.isError || !allows("edit", troubleshoot.data.status) || liveInvoiceOf(troubleshoot.data)) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {troubleshoot.isPending ? (
          <PageLoader />
        ) : troubleshoot.isError ? (
          <QueryError error={troubleshoot.error} />
        ) : (
          // The server refuses the edit too; say why instead of showing a form that can't be saved.
          <p className="text-sm text-muted-foreground">
            A troubleshoot can be edited only until the replacement email is sent to the customer and while it has no warranty invoice (cancel the
            invoice first).
          </p>
        )}
      </div>
    )
  }

  return (
    <TroubleshootForm
      title={`Edit troubleshoot ${troubleshoot.data.troubleshootNumber}`}
      submitLabel="Save changes"
      back={back}
      pending={updateTroubleshoot.isPending}
      troubleshoot={troubleshoot.data}
      onSubmit={(fields) => updateTroubleshoot.mutate({ id: troubleshoot.data.id, ...fields }, { onSuccess: () => navigate(back.to, { replace: true }) })}
    />
  )
}
