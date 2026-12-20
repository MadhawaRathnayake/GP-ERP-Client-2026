import { HistoryIcon } from "lucide-react"
import { useFormat } from "@/app/settings"
import { DetailCard } from "@/components/DetailCard"
import { jobActionLabels, type RepairJobEvent } from "./types"

// The repair job's history (plan D20), newest first: each step, who and when, and why for reopening and cancelling.
export function JobHistoryCard({ events }: { events: RepairJobEvent[] }) {
  const format = useFormat()

  return (
    <DetailCard title="History" icon={HistoryIcon} tone="amber" single>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
      ) : (
        <ol className="space-y-3">
          {events.toReversed().map((event) => (
            <li key={event.id} className="text-sm">
              <p className="font-medium">{jobActionLabels[event.action]}</p>
              <p className="text-xs text-muted-foreground">
                {format.dateTime(event.createdAt)}
                {event.creator && ` by ${event.creator.name}`}
              </p>
              {event.reason && <p className="mt-0.5 whitespace-pre-line">{event.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </DetailCard>
  )
}
