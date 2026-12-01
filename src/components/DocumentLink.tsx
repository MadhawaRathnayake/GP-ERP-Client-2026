import type { ReactNode } from "react"
import { Link } from "react-router-dom"

import { useCan, type PermissionKey } from "@/app/auth"
import { cn } from "@/lib/utils"

interface DocumentLinkProps {
  // The document's own VIEW permission: without it, the number is plain text.
  permission: PermissionKey
  to: string
  // The state it is in, when that isn't the usual one ("draft", "cancelled": a cancelled one is struck through).
  note?: string
  children: ReactNode
}

// A document's number (quotation, invoice, purchase order, GRN, …) where another screen shows it: a link to the
// document's page for users who may open it.
export function DocumentLink({ permission, to, note, children }: DocumentLinkProps) {
  const can = useCan()
  const struck = note === "cancelled" && "line-through"
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {can(permission) ? (
        <Link to={to} className={cn("font-mono text-primary hover:underline", struck)}>
          {children}
        </Link>
      ) : (
        <span className={cn("font-mono", struck)}>{children}</span>
      )}
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </span>
  )
}
