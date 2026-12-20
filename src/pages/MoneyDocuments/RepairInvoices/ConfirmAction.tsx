import type { LucideIcon } from "lucide-react"
import { ConfirmButton } from "@/components/ConfirmButton"
import { TopBarButton } from "@/components/TopBarButton"

interface ConfirmActionProps {
  icon: LucideIcon
  label: string
  blocker: string | null
  title: string
  description: string
  pending: boolean
  onConfirm: (close: () => void) => void
}

// A confirmation the payment method doesn't allow is shown disabled, saying why, instead of failing on the server.
// Used by the repair and warranty invoice pages.
export function ConfirmAction({ icon, label, blocker, title, description, pending, onConfirm }: ConfirmActionProps) {
  if (blocker) return <TopBarButton icon={icon} label={label} disabled title={blocker} />

  return <ConfirmButton icon={icon} label={label} primary title={title} description={description} pending={pending} onConfirm={onConfirm} />
}
