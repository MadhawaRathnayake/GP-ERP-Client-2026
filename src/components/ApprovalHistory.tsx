import { useFormat } from "@/app/settings"
import { cn } from "@/lib/utils"

// What every approvable document (IR, PO, stock transfer, an invoice's cancel requests) sends for each decision.
interface Approval {
  id: number
  decision: "approved" | "rejected" | "requested" | "withdrawn"
  isAutomatic: boolean
  reason: string | null
  createdAt: string
  creator: { name: string } | null
}

const decisionLabels: Record<Approval["decision"], string> = {
  approved: "Approved",
  rejected: "Rejected",
  requested: "Requested",
  withdrawn: "Withdrawn",
}

// Every decision, oldest first.
export function ApprovalHistory({ approvals }: { approvals: Approval[] }) {
  const format = useFormat()

  return (
    <section className="max-w-3xl space-y-2">
      <h2 className="text-lg font-semibold">Approval history</h2>
      {approvals.length === 0 ? (
        <p className="text-sm text-muted-foreground">No decisions yet.</p>
      ) : (
        <ul className="border-t">
          {approvals.map((approval) => (
            <li key={approval.id} className="space-y-1 border-b px-2 py-3">
              <p>
                <span
                  className={cn(
                    "font-medium",
                    approval.decision === "approved" && "text-status-confirmed",
                    approval.decision === "rejected" && "text-destructive",
                  )}
                >
                  {decisionLabels[approval.decision]}
                </span>
                {approval.isAutomatic && <span className="text-muted-foreground"> automatically (approval was off)</span>}{" "}
                <span className="text-sm text-muted-foreground">
                  {format.dateTime(approval.createdAt)}
                  {approval.creator && ` by ${approval.creator.name}`}
                </span>
              </p>
              {approval.reason && <p className="text-sm whitespace-pre-line">{approval.reason}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
