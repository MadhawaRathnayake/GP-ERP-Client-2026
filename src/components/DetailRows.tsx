import { CopyIcon } from "lucide-react"
import { type ReactNode } from "react"
import { toast } from "sonner"
import { Empty } from "@/components/DetailCard"
import { Button } from "@/components/ui/button"

// A detail page's labelled list of values (customer and supplier pages).
export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      <dl className="divide-y border-y">{children}</dl>
    </section>
  )
}

// One detail: the label on the left, the value (or a dash) on the right, and a Copy button for values people paste
// into emails and other systems.
export function DetailRow({ label, copy, children }: { label: string; copy?: string | null; children: ReactNode }) {
  const empty = children === null || children === undefined || children === false || children === ""

  return (
    <div className="grid gap-1 py-2.5 text-sm sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2">
        {empty ? <Empty /> : children}
        {!empty && copy && (
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground"
            aria-label={`Copy ${label.toLowerCase()}`}
            onClick={() =>
              navigator.clipboard.writeText(copy).then(
                () => toast.success(`${label} copied`),
                () => toast.error("Couldn't copy. Select the text and copy it instead."),
              )
            }
          >
            <CopyIcon />
          </Button>
        )}
      </dd>
    </div>
  )
}
