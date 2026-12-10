import { CopyIcon, EllipsisIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailSkeleton, Empty } from "@/components/DetailCard"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { HOME_COUNTRY, useCountryName } from "@/pages/Countries/api"

import { useDeleteSupplier, useSupplier, useUpdateSupplier } from "./api"

// The frosted look of the header buttons over the scene band.
const glass = "h-10 rounded-xl border border-foreground/10 bg-card/60 px-3 shadow-xs hover:bg-card"

export function SupplierPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const format = useFormat()
  const countryName = useCountryName()
  const { data: supplier, isPending, isError, error } = useSupplier(id)
  const deleteSupplier = useDeleteSupplier()
  const updateSupplier = useUpdateSupplier()
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/suppliers" label="Suppliers" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading supplier" /> : <QueryError error={error} />}
      </div>
    )
  }

  const address = [supplier.houseNumber, supplier.street, supplier.city].filter(Boolean).join(", ")
  const region = [supplier.district, supplier.province].filter(Boolean).join(", ")
  const place = [supplier.city, countryName(supplier.country)].filter(Boolean).join(", ")
  const canDelete = !supplier.isDeleted && can("SUPPLIERS.DELETE")
  const canRestore = supplier.isDeleted && can("SUPPLIERS.EDIT")

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <TopBarActions>
        <BackButton to="/suppliers" label="Suppliers" />
      </TopBarActions>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border bg-card px-2 py-1 font-mono text-xs font-medium">{supplier.code}</span>
            <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {supplier.country === HOME_COUNTRY ? "Local" : "International"}
            </span>
            {supplier.isDeleted && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                <span className="size-1.5 rounded-full bg-destructive" />
                Deleted
              </span>
            )}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight break-words">{supplier.name}</h1>
          <p className="text-sm text-muted-foreground">
            {place} · Supplier since {format.date(supplier.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canRestore && (
            <Button
              variant="outline"
              className={glass}
              disabled={updateSupplier.isPending}
              onClick={() => updateSupplier.mutate({ id: supplier.id, isDeleted: false })}
            >
              <RotateCcwIcon />
              Restore
            </Button>
          )}
          {canDelete && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className={cn(glass, "w-10 px-0")} aria-label="More actions">
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2Icon />
                  Delete supplier
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {can("SUPPLIERS.EDIT") && (
            <Button variant="strong" className="h-10 px-4" asChild>
              <Link to={`/suppliers/${supplier.id}/edit`}>
                <PencilIcon />
                Edit
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="max-w-3xl space-y-8">
          <Section title="Contact">
            <Row label="Phone" copy={supplier.phones.join(", ")}>
              {supplier.phones.length > 0 && (
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  {supplier.phones.map((phone) => (
                    <a key={phone} href={`tel:${phone}`} className="text-primary tabular-nums hover:underline">
                      {phone}
                    </a>
                  ))}
                </span>
              )}
            </Row>
            <Row label="Email" copy={supplier.email}>
              {supplier.email && (
                <a href={`mailto:${supplier.email}`} className="break-all text-primary hover:underline">
                  {supplier.email}
                </a>
              )}
            </Row>
          </Section>

          <Section title="Address">
            <Row label="Address" copy={address}>
              {address}
            </Row>
            <Row label="District">{region}</Row>
            <Row label="Country">{countryName(supplier.country)}</Row>
          </Section>

          <Section title="Tax and registration">
            <Row label="VAT number" copy={supplier.vatNumber}>
              {supplier.vatNumber}
            </Row>
            <Row label="TIN number" copy={supplier.tinNumber}>
              {supplier.tinNumber}
            </Row>
            <Row label="PV number" copy={supplier.pvNumber}>
              {supplier.pvNumber}
            </Row>
          </Section>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Created {format.dateTime(supplier.createdAt)}
          <br />
          {supplier.modifiedAt ? `Last changed ${format.dateTime(supplier.modifiedAt)}` : "Not changed since"}
        </p>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {supplier.code}?</DialogTitle>
            <DialogDescription>
              It is hidden from the suppliers list and keeps its history. You can restore it from this page.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={deleteSupplier.isPending}
              onClick={() =>
                deleteSupplier.mutate(supplier.id, { onSuccess: () => navigate("/suppliers", { replace: true }) })
              }
            >
              {deleteSupplier.isPending ? "Deleting…" : "Delete supplier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Section and Row match the customer page's (`CustomerPage.tsx`); change both together.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      <dl className="divide-y border-y">{children}</dl>
    </section>
  )
}

// One detail: the label on the left, the value (or a dash) on the right, and a Copy button for values people paste
// into emails and other systems.
function Row({ label, copy, children }: { label: string; copy?: string | null; children: ReactNode }) {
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
