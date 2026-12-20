import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { useRepairReceivedNote, useUpdateRepairReceivedNote } from "./api"
import { RepairReceivedNoteForm } from "./CreateRepairReceivedNotePage"
import { isEditable } from "./types"

export function EditRepairReceivedNotePage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const note = useRepairReceivedNote(id)
  const updateNote = useUpdateRepairReceivedNote()

  const back = { to: `/repair-received-notes/${id}`, label: "Repair received note" }

  if (note.isPending || note.isError || !isEditable(note.data.status)) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {note.isPending ? (
          <PageLoader />
        ) : note.isError ? (
          <QueryError error={note.error} />
        ) : (
          // The server refuses the edit too; say why instead of showing a form that can't be saved.
          <p className="text-sm text-muted-foreground">Only a received note can be edited, before its repair is confirmed.</p>
        )}
      </div>
    )
  }

  return (
    <RepairReceivedNoteForm
      title={`Edit repair received note ${note.data.repairReceivedNoteNumber}`}
      submitLabel="Save changes"
      back={back}
      pending={updateNote.isPending}
      note={note.data}
      onSubmit={(fields) => updateNote.mutate({ id: note.data.id, ...fields }, { onSuccess: () => navigate(back.to, { replace: true }) })}
    />
  )
}
