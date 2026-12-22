import { BanIcon, PackageCheckIcon, TruckIcon, UserCheckIcon, UserPlusIcon, type LucideIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { company } from "@/app/company"
import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { ConfirmButton } from "@/components/ConfirmButton"
import { ReasonButton } from "@/components/ReasonButton"
import { DetailSkeleton } from "@/components/DetailCard"
import { QueryError, SetupNeeded } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { cn } from "@/lib/utils"
import { useBranchName, useWarehouses } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { typeLabels } from "@/pages/MoneyDocuments/Invoices/types"
import {
  useCancelDeliveryNote,
  useConfirmDelivered,
  useDeliveryNote,
  useItemIssuers,
  useItemVerifiers,
  useSetDispatch,
  useSetItemIssuer,
  useSetItemVerifier,
} from "./api"
import { DeliveryNoteProgress, DeliveryNoteStatusLabel } from "./DeliveryNoteStatus"
import { type DeliveryNote, type DropdownUser } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

// The company's details (app/company.ts), as this document lays them out.
const sender = {
  address: company.street,
  city: `${company.city}, ${company.country}`,
  vatRegistration: `VAT Registration No: ${company.vatNumber}`,
  tin: `TIN No: ${company.tin}`,
  tel: company.phones,
  web: `${company.email} / ${company.website}`,
}

interface PersonDialogProps {
  icon: LucideIcon
  label: string
  description: string
  current: string | null
  // Also asks the warehouse (the verifier): the note's current one, and the one to start with.
  warehouse?: { current: number | null; suggested: number | null }
  // undefined while loading.
  users: DropdownUser[] | undefined
  loadError: string | undefined
  // What to say when there is nobody to pick (SetupNeeded).
  setup: { blocks: string; list: string; reason?: string }
  pending: boolean
  // warehouseId is null when the dialog doesn't ask it.
  onSave: (userId: string, warehouseId: number | null, close: () => void) => void
}

export function DeliveryNotePage() {
  const addressCountry = useAddressCountry()
  const { data: settings } = useSettings()
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: note, isPending, isError, error } = useDeliveryNote(id)
  const branchName = useBranchName(note?.branchId)
  const warehouse = useWarehouses().data?.find((row) => row.id === note?.warehouseId)

  const warehouseName = warehouse?.name

  // Whether the issuer must be someone other than the verifier: the note's warehouse decides (Admin → Warehouses).
  // Strict until the warehouses load; the server checks it again when issuing.
  const separatePeople = warehouse?.separateVerifierAndIssuer ?? true

  const isDraft = note?.status === "draft"

  // The verifier (with the warehouse) can be added or changed while it's a draft; the issuer comes after them and
  // issues it. A note verified before warehouses were asked is verified again first.
  const canSetVerifier = isDraft && can("DELIVERY_NOTES.SET_VERIFIER")

  const canSetIssuer = isDraft && note.itemVerifierId !== null && note.warehouseId !== null && can("DELIVERY_NOTES.SET_ISSUER")

  // As in the old system: once issued (both people added) and until it is confirmed delivered.
  const isIssued = note?.status === "issued"

  const verifiers = useItemVerifiers(canSetVerifier)
  const issuers = useItemIssuers(canSetIssuer)
  const setVerifier = useSetItemVerifier()
  const setIssuer = useSetItemIssuer()
  const confirmDelivered = useConfirmDelivered()
  const cancelNote = useCancelDeliveryNote()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/delivery-notes" label="Delivery notes" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading delivery note" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { invoice } = note

  const { customer } = invoice

  // The verifier's warehouse: the note's, else where the units were scanned (a suggestion), else asked.
  const unitsIn = invoice.serialPicks.find((pick) => pick.serialItem.warehouseId !== null)?.serialItem.warehouseId ?? null

  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")

  // The printed "Order Date": the invoice's date in the company's timezone, "16-11-2026".
  const orderDate = new Intl.DateTimeFormat("en-GB", { timeZone: settings?.timezone, day: "2-digit", month: "2-digit", year: "numeric" })
    .format(new Date(invoice.finalizedAt ?? note.createdAt))
    .replaceAll("/", "-")

  const info: [string, string][] = [
    ["Order Date", invoice.finalizedAt ? format.date(invoice.finalizedAt) : "-"],
    ["Delivery Note No.", note.deliveryNoteNumber],
    ["Customer Code", customer.code],
    ["Dispatch Date", note.dispatchDate ? format.date(note.dispatchDate) : "-"],
    ["Delivery Method", note.deliveryMethod ?? "-"],
    ...(invoice.type !== "sales" ? ([["Type", typeLabels[invoice.type]]] satisfies [string, string][]) : []),
  ]

  const serialLines = invoice.items
    .map((item) => ({ item, picks: invoice.serialPicks.filter((pick) => pick.productId === item.productId) }))
    .filter((line) => line.picks.length > 0)

  const band = note.status === "cancelled"
    ? "bg-destructive"
    : note.status === "delivered"
      ? "bg-status-done"
      : note.status === "issued" || note.itemVerifierId
        ? "bg-status-confirmed"
        : "bg-status-open"

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <TopBarActions>
        <BackButton to="/delivery-notes" label="Delivery notes" />
        {canSetVerifier && (
          <PersonDialog
            icon={UserCheckIcon}
            label={note.itemVerifierId ? "Change verifier" : "Add verifier"}
            description="The person who checks the items against the invoice, and the warehouse the items leave from. That warehouse must have them in stock."
            current={note.itemVerifierId}
            warehouse={{ current: note.warehouseId, suggested: note.warehouseId ?? unitsIn }}
            users={verifiers.data}
            loadError={verifiers.error?.message}
            setup={{ blocks: "add the item verifier", list: "Item verifier on delivery notes" }}
            pending={setVerifier.isPending}
            onSave={(userId, warehouseId, close) =>
              warehouseId !== null && setVerifier.mutate({ id: note.id, userId, warehouseId }, { onSuccess: close })
            }
          />
        )}
        {canSetIssuer && (
          <PersonDialog
            icon={UserPlusIcon}
            label="Add issuer"
            description={`The person who issues the items.${separatePeople ? ` In ${warehouseName ?? "this warehouse"} it can't be the item verifier (${note.itemVerifier?.name}).` : ""} This issues the delivery note: its items leave stock in ${warehouseName ?? "the warehouse"}, and neither person nor the warehouse can be changed after it.`}
            current={null}
            users={separatePeople ? issuers.data?.filter((user) => user.id !== note.itemVerifierId) : issuers.data}
            loadError={issuers.error?.message}
            setup={{
              blocks: "issue this delivery note",
              list: "Item issuer on delivery notes",
              // The list isn't empty: its only person verified these items, and this warehouse needs someone else.
              reason:
                separatePeople && issuers.data && issuers.data.length > 0
                  ? `The only item issuer, ${note.itemVerifier?.name ?? "the verifier"}, verified these items, and ${warehouseName ?? "this warehouse"} needs a different person to issue them.`
                  : undefined,
            }}
            pending={setIssuer.isPending}
            onSave={(userId, _warehouseId, close) => setIssuer.mutate({ id: note.id, userId }, { onSuccess: close })}
          />
        )}
        {isIssued && can("DELIVERY_NOTES.CONFIRM_DELIVERED") && (
          <ConfirmButton
            icon={PackageCheckIcon}
            label="Confirm delivered"
            title="Confirm delivered"
            description={`Mark delivery note ${note.deliveryNoteNumber} as delivered to ${customer.name}. Its dispatch date and delivery method can't be changed after this.`}
            primary
            pending={confirmDelivered.isPending}
            onConfirm={(close) => confirmDelivered.mutate(note.id, { onSuccess: close })}
          />
        )}
        {isIssued && can("DELIVERY_NOTES.SET_DISPATCH") && <DispatchDialog note={note} />}
        {isDraft && invoice.warrantyClaimId === null && can("DELIVERY_NOTES.CANCEL") && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel delivery note"
            title={`Cancel ${note.deliveryNoteNumber}?`}
            description="Nothing leaves the warehouse: the invoice keeps its products committed and can get a new delivery note. Say why it is cancelled. This can't be undone."
            destructive
            pending={cancelNote.isPending}
            onConfirm={(reason, close) => cancelNote.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {/* Two copies of the same note, as in the old system. A cancelled note has none. */}
        {note.status !== "cancelled" &&
          (["Customer", "Warehouse"] as const).map((copy) => (
            <PdfButtons
              key={copy}
              name={copy.toLowerCase()}
              fileName={`${note.deliveryNoteNumber} ${customer.name} (${copy} Copy).pdf`}
              document={() =>
                import("./DeliveryNoteDocument").then((module) => (
                  <module.DeliveryNoteDocument
                    note={note}
                    copy={copy}
                    orderDate={orderDate}
                    countryName={addressCountry(customer.country)}
                  />
                ))
              }
            />
          ))}
        {/* As in the old system: once delivered, for the lines that carry a warranty. */}
        {note.status === "delivered" && invoice.items.some((item) => item.warrantyMonths > 0) && (
          <PdfButtons
            name="warranty card"
            fileName={`${note.deliveryNoteNumber} ${customer.name} (Warranty Card).pdf`}
            document={() =>
              import("./WarrantyCardDocument").then((module) => (
                <module.WarrantyCardDocument note={note} invoiceDate={orderDate} countryName={addressCountry(customer.country)} />
              ))
            }
          />
        )}
      </TopBarActions>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isDraft ? "Draft delivery note" : "Delivery note"} {note.deliveryNoteNumber}
        </h1>
        <div className="w-full max-w-md">
          <DeliveryNoteProgress note={note} />
        </div>
      </div>
      {/* The same sheet as the quotation and invoice pages, titled DELIVERY NOTE. */}
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, band)}>
          <div className={backCardFadeClass} />
        </div>
        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead: the logo, the company on the left, the note's details on the right. */}
            <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-60" />
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                {sender.address}
                <br />
                {sender.city}
                <br />
                {sender.tel}
                <br />
                {sender.web}
              </address>
              <div className="sm:w-64">
                <h2 className="mb-2 text-base font-semibold tracking-wide">DELIVERY NOTE</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  {info.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="text-right">{value}</dd>
                    </div>
                  ))}
                  <dt className="text-muted-foreground">Invoice No.</dt>
                  <dd className="text-right">
                    <Link to={`/${invoice.warrantyClaimId ? "warranty-invoices" : "invoices"}/${invoice.id}`} className="text-primary hover:underline">
                      {invoice.invoiceNumber ?? "Open"}
                    </Link>
                  </dd>
                </dl>
              </div>
            </div>
            {/* Bill To on the left, Deliver To on the right, as on the printed note. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">Bill To:</p>
                <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                  <Link to={`/customers/${customer.id}`} className="font-medium text-primary hover:underline">
                    {customer.name}
                  </Link>
                  {(address || addressCountry(customer.country)) && <p>{[address, addressCountry(customer.country)].filter(Boolean).join(", ")}</p>}
                  {customer.phones.length > 0 && <p>{customer.phones.join(" / ")}</p>}
                  {customer.email && <p>{customer.email}</p>}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">Deliver To:</p>
                <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                  {invoice.deliveryLocation ? (
                    <p className="whitespace-pre-line">{invoice.deliveryLocation}</p>
                  ) : (
                    <p className="text-muted-foreground">No delivery location on the invoice: the customer&apos;s address above.</p>
                  )}
                </div>
              </div>
            </div>
            {/* The invoice's products. Only this table scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-center">
                    <th className="w-10">#</th>
                    <th>Item Description</th>
                    <th>Image</th>
                    <th className="text-right!">Ordered</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {invoice.items.map((item) => {
                    return (
                      <tr key={item.lineNo} className="[&>td]:px-2 [&>td]:py-3 [&>td]:text-center">
                        <td>{item.lineNo}</td>
                        <td className="leading-relaxed">
                          {item.description}
                          <span className="block text-muted-foreground">{item.product.sku}</span>
                          {item.warrantyEndsAt && (
                            <span className="block text-muted-foreground">Warranty until {format.date(item.warrantyEndsAt)}</span>
                          )}
                        </td>
                        <td>
                          <span className="inline-flex justify-center">
                            <ProductThumbnail src={item.product.imageUrl} alt={item.description} />
                          </span>
                        </td>
                        <td className="text-right! text-sm font-semibold tabular-nums">{item.quantity}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {/* The verifier and issuer, as the signature grid at the foot of the printed note. */}
            <div className="overflow-x-auto">
              <table className="w-full max-w-lg min-w-[24rem] border text-xs [&_td]:border [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:px-3 [&_th]:py-2">
                <thead className="bg-muted/50 font-semibold">
                  <tr>
                    <th className="w-24" />
                    <th>Verifier</th>
                    <th>Issuer</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-medium">Name</td>
                    <td>{note.itemVerifier?.name ?? note.oldItemVerifierName ?? <span className="text-muted-foreground">Not added yet</span>}</td>
                    <td>{note.itemIssuer?.name ?? note.oldItemIssuerName ?? <span className="text-muted-foreground">Not added yet</span>}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Warehouse</td>
                    <td colSpan={2}>{note.warehouseId !== null ? warehouseName : "-"}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Issued</td>
                    <td colSpan={2}>{note.issuedAt ? format.dateTime(note.issuedAt) : "-"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {serialLines.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Serial Numbers ({note.deliveryNoteNumber})</h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[36rem] border-y text-xs">
                    <thead className="border-b font-semibold">
                      <tr className="[&>th]:px-2 [&>th]:py-2 [&>th]:text-left">
                        <th className="w-1/3">Item</th>
                        <th>Serial Numbers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {serialLines.map(({ item, picks }) => (
                        <tr key={item.lineNo} className="[&>td]:px-2 [&>td]:py-2 [&>td]:align-top">
                          <td className="leading-relaxed">
                            {item.description}
                            <span className="block text-muted-foreground">{item.product.sku}</span>
                          </td>
                          <td>
                            <span className="flex flex-wrap gap-1.5">
                              {picks.map(({ serialItem }) => (
                                <span key={serialItem.id} className="rounded bg-muted px-1.5 py-0.5 font-mono">
                                  {serialItem.serialNumber}
                                  {serialItem.accessories.map((accessory) => ` (${accessory.accessory.name} Serial: ${accessory.serialNumber})`).join(" |")}
                                </span>
                              ))}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
      {/* What the printed note leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">
            <DeliveryNoteStatusLabel status={note.status} />
          </Info>
          {note.isImported && <Info label="Source">Imported from the old system</Info>}
          <Info label="Branch">{branchName}</Info>
          <Info label="Warehouse">{note.warehouseId !== null ? warehouseName : isDraft && note.itemVerifierId && "Not picked yet: change the verifier to pick it"}</Info>
          <Info label="Created">{`${format.dateTime(note.createdAt)}${note.creator ? ` by ${note.creator.name}` : ""}`}</Info>
          <Info label="Invoice">
            <Link to={`/${invoice.warrantyClaimId ? "warranty-invoices" : "invoices"}/${invoice.id}`} className="text-primary hover:underline">
              {invoice.invoiceNumber ?? "Open"}
            </Link>
            {invoice.finalizedAt && ` · finalized ${format.dateTime(invoice.finalizedAt)}`}
          </Info>
          {note.isImported && (note.oldItemVerifierName || note.oldItemIssuerName) && (
            <Info label="Names in the old system">
              {[note.oldItemVerifierName && `Verifier: ${note.oldItemVerifierName}`, note.oldItemIssuerName && `Issuer: ${note.oldItemIssuerName}`].filter(Boolean).join("\n")}
            </Info>
          )}
          <Info label="Issued">{note.issuedAt && `${format.dateTime(note.issuedAt)}${note.itemIssuer ? ` by ${note.itemIssuer.name}` : ""}`}</Info>
          <Info label="Delivered">{note.deliveredAt && `${format.dateTime(note.deliveredAt)}${note.deliveredBy ? ` by ${note.deliveredBy.name}` : ""}`}</Info>
          {note.status === "cancelled" && (
            <Info label="Cancelled">{note.cancelledAt && `${format.dateTime(note.cancelledAt)}${note.canceller ? ` by ${note.canceller.name}` : ""}`}</Info>
          )}
          {note.status === "cancelled" && <Info label="Cancel reason">{note.cancelReason}</Info>}
          <Info label="Modified">{note.modifiedAt && format.dateTime(note.modifiedAt)}</Info>
        </dl>
      </Card>
    </div>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children || "—"}</dd>
    </div>
  )
}

// The dispatch date and delivery method, both changeable until the note is delivered. The method is free text, as in
// the old system.
function DispatchDialog({ note }: { note: DeliveryNote }) {
  const setDispatch = useSetDispatch()
  const [open, setOpen] = useState(false)
  const [dispatchDate, setDispatchDate] = useState("")

  const [deliveryMethod, setDeliveryMethod] = useState("")

  const canSave = dispatchDate !== "" && !setDispatch.isPending

  const onOpenChange = (next: boolean) => {
    if (next) {
      // Today, in the browser's day, when none is set yet.
      setDispatchDate(note.dispatchDate ?? new Date().toLocaleDateString("en-CA"))
      setDeliveryMethod(note.deliveryMethod ?? "")
    }
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <TopBarButton icon={TruckIcon} label={note.dispatchDate ? "Change dispatch" : "Set dispatch"} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dispatch details</DialogTitle>
          <DialogDescription>When the items are sent and how. Both print on the delivery note.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="dispatch-date">Dispatch date</Label>
          <Input id="dispatch-date" type="date" value={dispatchDate} onChange={(event) => setDispatchDate(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="delivery-method">Delivery method</Label>
          <Input
            id="delivery-method"
            value={deliveryMethod}
            maxLength={200}
            placeholder="Company lorry"
            onChange={(event) => setDeliveryMethod(event.target.value)}
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button
            disabled={!canSave}
            onClick={() => setDispatch.mutate({ id: note.id, dispatchDate, deliveryMethod }, { onSuccess: () => setOpen(false) })}
          >
            {setDispatch.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Picks one user from a dropdown set up in Admin → Dropdowns (and, for the verifier, the warehouse).
function PersonDialog({ icon, label, description, current, warehouse, users, loadError, setup, pending, onSave }: PersonDialogProps) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState("")

  const [warehouseId, setWarehouseId] = useState<number | null>(null)

  const unchanged = picked === current && warehouseId === (warehouse?.current ?? null)

  const canSave = picked !== "" && (!warehouse || warehouseId !== null) && !unchanged && !pending

  const onOpenChange = (next: boolean) => {
    if (next) {
      setPicked(current ?? "")
      setWarehouseId(warehouse?.suggested ?? null)
    }
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <TopBarButton icon={icon} label={label} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {loadError ? (
          <p className="text-sm text-destructive">Could not load the list: {loadError}</p>
        ) : !users ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : users.length === 0 ? (
          <SetupNeeded inline {...setup} />
        ) : (
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a person" />
            </SelectTrigger>
            <SelectContent>
              {users.map((user) => (
                <SelectItem key={user.id} value={user.id}>
                  {user.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {warehouse && users && users.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="note-warehouse">Warehouse the items leave from</Label>
            <WarehouseSelect id="note-warehouse" value={warehouseId} onChange={setWarehouseId} className="w-full" />
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button disabled={!canSave} onClick={() => onSave(picked, warehouseId, () => setOpen(false))}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
