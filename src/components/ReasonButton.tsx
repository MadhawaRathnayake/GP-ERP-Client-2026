import { type LucideIcon } from "lucide-react"
import { useState } from "react"
import { TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface ReasonButtonProps {
  icon: LucideIcon
  label: string
  title: string
  description: string
  destructive?: boolean
  pending: boolean
  // `close` closes the dialog; call it when the action succeeds.
  onConfirm: (reason: string, close: () => void) => void
}

// Like ConfirmButton, but the action needs a reason (reject, cancel).
export function ReasonButton({ icon, label, title, description, destructive, pending, onConfirm }: ReasonButtonProps) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")

  const changeOpen = (next: boolean) => {
    if (!next) setReason("")
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <TopBarButton icon={icon} label={label} tone={destructive ? "danger" : "soft"} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reason">Reason</Label>
          <Input id="reason" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending || reason.trim() === ""}
            onClick={() => onConfirm(reason.trim(), () => changeOpen(false))}
          >
            {pending ? "Saving…" : label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
