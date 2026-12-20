import { AlertTriangleIcon, RefreshCwIcon, SearchCheckIcon } from "lucide-react"
import { Link, useSearchParams } from "react-router-dom"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { PageLoader } from "@/components/PageLoader"
import { Pagination } from "@/components/Pagination"
import { SearchInput } from "@/components/SearchInput"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SEARCH_DELAY_MS, useDebounced, useListParams } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useUsers } from "@/pages/Admin/api"
import { useCheckContentful, useSyncAllChanges, useSyncChange, useSyncChanges, useSyncSummary } from "./api"
import {
  AUTO_SYNC_HOURS,
  syncChangeKindLabels,
  syncFieldLabels,
  type SyncChange,
  type SyncChangeKind,
  type SyncFieldValue,
} from "./types"

function autoSyncIn(createdAt: string) {
  const hoursLeft = Math.ceil(AUTO_SYNC_HOURS - (Date.now() - new Date(createdAt).getTime()) / 3_600_000)
  return hoursLeft > 0 ? `syncs automatically in ${hoursLeft}h` : "syncs automatically soon"
}

const showValue = (value: SyncFieldValue) => (value === null ? "—" : typeof value === "boolean" ? (value ? "Yes" : "No") : value)

const tabLabels = { pending: "Pending", history: "History" }
const kindTones: Record<SyncChangeKind, PillTone> = { create: "good", update: "info", delete: "bad" }

// Products come one way from Contentful. Each change found there waits here until someone syncs it, or it syncs
// itself after 24 hours unless a blocking warning stops it. A section of the Admin page: its SKU search is `?sku=`, as
// the Admin page's own `?q=` searches its other sections.
export function ProductSyncCard() {
  const can = useCan()
  const list = useListParams(20)
  const [searchParams] = useSearchParams()
  const sku = useDebounced((searchParams.get("sku") ?? "").trim(), SEARCH_DELAY_MS)

  const tab = list.choice("tab", tabLabels, "pending")

  const summary = useSyncSummary()

  const changes = useSyncChanges({
    status: tab === "pending" ? "pending" : undefined,
    sku,
    page: list.page,
    limit: list.limit,
  })

  const checkContentful = useCheckContentful()

  const syncAll = useSyncAllChanges()

  const syncable = summary.data ? summary.data.pending - summary.data.blocked : 0

  return (
    <div className="space-y-4">
      <TopBarActions>
        <SearchInput placeholder="Search product changes by SKU…" param="sku" />
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {summary.data
              ? `${summary.data.pending} pending · ${summary.data.blocked} blocked`
              : "Product changes from Contentful."}
          </p>
          <nav className="flex w-fit gap-0.5 rounded-xl border border-foreground/10 bg-card/60 p-1 shadow-xs">
            {Object.entries(tabLabels).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => list.set("tab", id === "pending" ? undefined : id)}
                className={cn(
                  "h-8 rounded-lg px-3 text-sm transition-colors",
                  tab === id ? "bg-card font-semibold text-foreground shadow-sm" : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex gap-2">
          {can("PRODUCT_SYNC.CHECK") && (
            <Button variant="outline" className="h-10 px-4" disabled={checkContentful.isPending} onClick={() => checkContentful.mutate()}>
              <SearchCheckIcon className={cn(checkContentful.isPending && "animate-pulse")} />
              {checkContentful.isPending ? "Checking…" : "Check now"}
            </Button>
          )}
          {can("PRODUCT_SYNC.SYNC") && (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="strong" className="h-10 px-4" disabled={syncable === 0 || syncAll.isPending}>
                  <RefreshCwIcon className={cn(syncAll.isPending && "animate-spin")} />
                  {syncAll.isPending ? "Syncing…" : "Sync all"}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Sync {syncable} change(s)?</DialogTitle>
                  <DialogDescription>
                    Every pending change no warning blocks is written into the ERP's products. Blocked ones stay here.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button onClick={() => syncAll.mutate()}>Sync all</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
      {changes.isPending ? (
        <PageLoader />
      ) : changes.isError ? (
        <QueryError error={changes.error} />
      ) : changes.data.total === 0 ? (
        <p className="text-sm text-muted-foreground">
          {sku ? `No changes match "${sku}".` : tab === "pending" ? "Nothing waiting to sync." : "No changes yet."}
        </p>
      ) : (
        <div className="space-y-4">
          <div className={cn("space-y-4 transition-opacity", changes.isPlaceholderData && "opacity-60")}>
            {changes.data.data.map((change) => (
              <SyncChangeCard key={change.id} change={change} />
            ))}
          </div>
          <Pagination
            page={list.page}
            pageSize={list.limit}
            total={changes.data.total}
            label="changes"
            onPageChange={list.setPage}
            onPageSizeChange={list.setLimit}
          />
        </div>
      )}
    </div>
  )
}

function SyncChangeCard({ change }: { change: SyncChange }) {
  const can = useCan()
  const format = useFormat()
  const syncChange = useSyncChange()

  const blockingWarning = change.warnings.find((warning) => warning.blocking)

  const isPending = change.status === "pending"

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        {change.productId ? (
          <Link to={`/products/${change.productId}`} className="font-mono font-medium text-primary hover:underline">
            {change.sku}
          </Link>
        ) : (
          <span className="font-mono font-medium">{change.sku}</span>
        )}
        <StatusPill tone={kindTones[change.kind]}>{syncChangeKindLabels[change.kind]}</StatusPill>
        <span className="text-sm text-muted-foreground">Found {format.dateTime(change.createdAt)}</span>
        {isPending && !blockingWarning && !change.error && (
          <span className="text-sm text-muted-foreground">· {autoSyncIn(change.createdAt)}</span>
        )}
        {!isPending && <SyncedBy change={change} />}
      </div>
      {change.changes.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Field</TableHead>
                <TableHead>ERP</TableHead>
                <TableHead>Contentful</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {change.changes.map(({ field, erp, cms }) => (
                <TableRow key={field}>
                  <TableCell className="font-medium">{syncFieldLabels[field] ?? field}</TableCell>
                  <TableCell className="whitespace-normal break-all text-muted-foreground">{showValue(erp)}</TableCell>
                  <TableCell className="whitespace-normal break-all">{showValue(cms)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {change.warnings.map((warning) => (
        <p
          key={warning.code}
          className={cn("flex items-start gap-2 text-sm", warning.blocking ? "text-destructive" : "text-chart-3")}
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          {warning.blocking ? `Can't be synced: ${warning.message}` : warning.message}
        </p>
      ))}
      {change.error && <p className="text-sm text-destructive">Automatic sync failed: {change.error}</p>}
      {isPending && can("PRODUCT_SYNC.SYNC") && (
        // A disabled button gets no hover, so the reason sits on its wrapper.
        <span title={blockingWarning?.message} className="inline-block">
          <Button disabled={!!blockingWarning || syncChange.isPending} onClick={() => syncChange.mutate(change.id)}>
            <RefreshCwIcon className={cn(syncChange.isPending && "animate-spin")} />
            {syncChange.isPending ? "Syncing…" : "Sync"}
          </Button>
        </span>
      )}
    </div>
  )
}

function SyncedBy({ change }: { change: SyncChange }) {
  const can = useCan()
  const format = useFormat()
  // User names are only readable with USERS.VIEW; without it the id is shown.
  const users = useUsers(can("USERS.VIEW"))

  const userName = users.data?.find((user) => user.id === change.modifiedBy)?.name ?? change.modifiedBy

  const text =
    change.status === "superseded"
      ? "Replaced by a newer change"
      : change.status === "autoSynced"
        ? "Synced automatically"
        : `Synced by ${userName ?? "the system"}`

  return (
    <span className="text-sm text-muted-foreground">
      · {text}
      {change.syncedAt && ` ${format.dateTime(change.syncedAt)}`}
    </span>
  )
}
