import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { useRepair, useUpdateRepair } from "./api"
import { RepairForm } from "./CreateRepairPage"
import { isEditable, repairCustomerName } from "./types"

export function EditRepairPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const repair = useRepair(id)
  const updateRepair = useUpdateRepair()

  const back = { to: `/repairs/${id}`, label: "Repair" }

  if (repair.isPending || repair.isError || !isEditable(repair.data.status)) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {repair.isPending ? (
          <PageLoader />
        ) : repair.isError ? (
          <QueryError error={repair.error} />
        ) : (
          // The server refuses the edit too; say why instead of showing a form that can't be saved.
          <p className="text-sm text-muted-foreground">Only a repair in progress can be edited. A completed one is reopened first.</p>
        )}
      </div>
    )
  }

  const saved = repair.data

  return (
    <RepairForm
      title={`Edit repair ${saved.repairNumber}`}
      submitLabel="Save changes"
      back={back}
      pending={updateRepair.isPending}
      note={{ ...saved.repairReceivedNote, customerName: repairCustomerName(saved) }}
      repair={saved}
      onSubmit={(fields) => updateRepair.mutate({ id: saved.id, ...fields }, { onSuccess: () => navigate(back.to, { replace: true }) })}
    />
  )
}
