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

interface ConfirmButtonProps {
  icon: LucideIcon
  label: string
  title: string
  description: string
  // Red button and confirm, for cancelling and deleting.
  destructive?: boolean
  // Filled: the page's main next step (approve, confirm, finalize).
  primary?: boolean
  pending: boolean
  // Called with a function that closes the dialog, for the mutation's onSuccess.
  onConfirm: (close: () => void) => void
}

// A top-bar button that asks to confirm before it acts.
export function ConfirmButton({ icon, label, title, description, destructive, primary, pending, onConfirm }: ConfirmButtonProps) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <TopBarButton icon={icon} label={label} tone={primary ? "main" : destructive ? "danger" : "soft"} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={() => onConfirm(() => setOpen(false))}
          >
            {pending ? "Saving…" : label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
