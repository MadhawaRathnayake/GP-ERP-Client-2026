import {
  ActivityIcon,
  BadgeCheckIcon,
  BanIcon,
  BatteryChargingIcon,
  CalendarIcon,
  CheckIcon,
  CopyIcon,
  CpuIcon,
  FingerprintIcon,
  HashIcon,
  HistoryIcon,
  MailIcon,
  MapPinIcon,
  MessageCircleIcon,
  MessageSquareTextIcon,
  PencilIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react"
import { useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { useCan, useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useBranchName } from "@/pages/Admin/api"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { invoiceNumberOf, statusLabels as invoiceStatusLabels } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"

import { useCancelTroubleshoot, useConfirmReplacement, useDeleteTroubleshoot, useSetFee, useTroubleshoot } from "./api"
import {
  allows,
  claimLifecycle,
  customerNameOf,
  eventLabels,
  gridPhaseLabels,
  gridSystemLabels,
  liveInvoiceOf,
  statusLabels,
  whatsAppMessage,
  type Troubleshoot,
  type TroubleshootEvent,
} from "./types"

const statusTones: Record<Troubleshoot["status"], PillTone> = {
  inProgress: "info",
  replacementConfirmed: "good",
  emailSent: "good",
  invoiced: "good",
  issued: "good",
  cancelled: "bad",
}

// Once the manufacturer approved the replacement, its warranty replacement form can be printed.
const hasApproval = (status: Troubleshoot["status"]) =>
  status === "replacementConfirmed" || status === "emailSent" || status === "invoiced" || status === "issued"

export function TroubleshootPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const { data: me } = useMe()
  const format = useFormat()
  const { data: troubleshoot, isPending, isError, error } = useTroubleshoot(id)
  const branchName = useBranchName(troubleshoot?.branchId)
  const cancel = useCancelTroubleshoot()
  const remove = useDeleteTroubleshoot()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/troubleshoots" label="Troubleshoots" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading troubleshoot" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, troubleshootNumber: number } = troubleshoot
  const customerName = customerNameOf(troubleshoot)
  // While it has a warranty invoice that isn't cancelled, editing, the fee and the cancel go through that invoice (the
  // server refuses them here too).
  const liveInvoice = liveInvoiceOf(troubleshoot)
  // Sent once; again only by someone who may resend it (plan D28).
  const emailed = troubleshoot.emailSentAt !== null
  const canEmail = allows("sendEmail", status) && can("TROUBLESHOOTS.SEND_EMAIL") && (!emailed || can("TROUBLESHOOTS.RESEND_EMAIL"))

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/troubleshoots" label="Troubleshoots" />
        {allows("edit", status) && !liveInvoice && can("TROUBLESHOOTS.EDIT") && <TopBarButton to={`/troubleshoots/${troubleshoot.id}/edit`} icon={PencilIcon} label="Edit" />}
        {allows("delete", status) && can("TROUBLESHOOTS.DELETE") && (
          <ConfirmButton
            icon={Trash2Icon}
            label="Delete"
            destructive
            title={`Delete ${number}?`}
            description="Only a troubleshoot nothing has happened to yet can be deleted. Once the replacement is confirmed it is cancelled instead, so its history stays."
            pending={remove.isPending}
            onConfirm={(close) =>
              remove.mutate(troubleshoot.id, {
                onSuccess: () => {
                  close()
                  navigate("/troubleshoots")
                },
              })
            }
          />
        )}
        {allows("cancel", status) && !liveInvoice && can("TROUBLESHOOTS.CANCEL") && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel"
            title={`Cancel ${number}?`}
            description="The warranty claim stops here (e.g. the manufacturer refused it, or the customer withdrew it). It can't be reopened."
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: troubleshoot.id, reason }, { onSuccess: close })}
          />
        )}
        {allows("confirmReplacement", status) && can("TROUBLESHOOTS.CONFIRM_REPLACEMENT") && <ConfirmReplacementButton troubleshoot={troubleshoot} />}
        {canEmail && <TopBarButton to={`/troubleshoots/${troubleshoot.id}/email`} icon={MailIcon} label={emailed ? "Send email again" : "Send email"} />}
        {allows("setFee", status) && !liveInvoice && can("TROUBLESHOOTS.SET_FEE") && <FeeButton troubleshoot={troubleshoot} />}
        {allows("createInvoice", status) && !liveInvoice && can("WARRANTY_INVOICES.CREATE") && (
          <TopBarButton tone="main" to={`/warranty-invoices/create?troubleshootId=${troubleshoot.id}`} icon={ShieldCheckIcon} label="Create warranty invoice" />
        )}
        {status !== "cancelled" && <WhatsAppButton troubleshoot={troubleshoot} />}
        <PdfButtons
          name="TS form"
          fileName={`${number} ${troubleshoot.installerName}.pdf`}
          document={() => import("./TroubleshootDocument").then((module) => <module.TroubleshootDocument troubleshoot={troubleshoot} />)}
        />
        {hasApproval(status) && (
          <PdfButtons
            name="warranty form"
            fileName={`Warranty replacement ${number} ${troubleshoot.installerName}.pdf`}
            document={() => import("./WarrantyReplacementDocument").then((module) => <module.WarrantyReplacementDocument troubleshoot={troubleshoot} contact={{ name: me?.name ?? "", email: me?.email ?? "" }} />)}
          />
        )}
      </TopBarActions>

      {/* Profile: the number and customer, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-56 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-4/15 px-4 text-chart-4">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">TS</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{number}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{customerName}</h1>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={statusTones[status]} dot>
                  {statusLabels[status]}
                </StatusPill>
                {troubleshoot.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x border-t sm:grid-cols-4">
          <StatTile icon={CalendarIcon} tone="amber" label="Reported" value={format.date(troubleshoot.reportedAt)} />
          <StatTile icon={MapPinIcon} tone="blue" label="Installed" value={format.date(troubleshoot.installationDate)} />
          <StatTile icon={HashIcon} tone="violet" label="Manufacturer ref." value={troubleshoot.manufacturerReference ?? "—"} />
          {/* Once invoiced, the invoice's figure (its fee may differ from the claim's, plan §5.2). */}
          {liveInvoice ? (
            <StatTile icon={ReceiptIcon} tone="teal" label="Warranty invoice total" value={format.money(liveInvoice.grandTotal)} />
          ) : (
            <StatTile icon={ReceiptIcon} tone="teal" label="Fee (without VAT)" value={troubleshoot.fee === null ? "No fee" : format.money(troubleshoot.fee)} />
          )}
        </div>
      </Card>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={claimLifecycle(troubleshoot)} label={statusLabels[status]} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <DetailCard title="Faulty unit" icon={CpuIcon} tone="violet">
            <Field label="Model">
              {troubleshoot.product && <span className="block font-medium">{troubleshoot.product.sku}</span>}
              {troubleshoot.model}
            </Field>
            <Field label="Serial number">
              {troubleshoot.serialItemId ? (
                <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${troubleshoot.serialItemId}`}>
                  {troubleshoot.serialNumber}
                </DocumentLink>
              ) : (
                troubleshoot.serialNumber && <span className="font-mono">{troubleshoot.serialNumber}</span>
              )}
            </Field>
            <Field label="Software version">{troubleshoot.softwareVersion}</Field>
            <Field label="DC insulation (ISO) check">{yesNo(troubleshoot.dcInsulationOk, "Passed", "Failed")}</Field>
          </DetailCard>

          <DetailCard title="Failure" icon={ActivityIcon} tone="rose">
            <Field label="Error code">{troubleshoot.errorCode}</Field>
            <Field label="Error message">{troubleshoot.errorMessage}</Field>
            <Field label="Error shown on the display" wide>
              {troubleshoot.errorDisplay}
            </Field>
            <Field label="LED lights on">{ledsOn(troubleshoot)}</Field>
            <Field label="Display">{yesNo(troubleshoot.displayOn, "On", "Off")}</Field>
            <Field label="Grid connection">{troubleshoot.gridPhase && gridPhaseLabels[troubleshoot.gridPhase]}</Field>
            <Field label="Grid system">{troubleshoot.gridSystem && gridSystemLabels[troubleshoot.gridSystem]}</Field>
            <Field label="AC voltage">
              {readings([
                ["L1", troubleshoot.acVoltageL1],
                ["L2", troubleshoot.acVoltageL2],
                ["L3", troubleshoot.acVoltageL3],
                ["N-PE", troubleshoot.acVoltageNPe],
              ])}
            </Field>
            <Field label="PV voltage">
              {readings([
                ["DC1", troubleshoot.pvVoltageDc1],
                ["DC2", troubleshoot.pvVoltageDc2],
                ["DC3", troubleshoot.pvVoltageDc3],
                ["DC4", troubleshoot.pvVoltageDc4],
              ])}
            </Field>
          </DetailCard>

          {(troubleshoot.batteryVoltage || troubleshoot.batteryCellVoltages.length > 0) && (
            <DetailCard title="Battery" icon={BatteryChargingIcon} tone="teal">
              <Field label="Battery voltage">{troubleshoot.batteryVoltage}</Field>
              <Field label="Faulty cells">{readings(troubleshoot.batteryCellVoltages.map(({ cell, voltage }) => [`Cell ${cell}`, voltage]))}</Field>
            </DetailCard>
          )}

          <DetailCard title="Installation" icon={MapPinIcon} tone="amber">
            <Field label="Installer company">{troubleshoot.installerName}</Field>
            <Field label="Distributor company">{troubleshoot.distributorName}</Field>
            <Field label="Location">{[troubleshoot.city, troubleshoot.country].join(", ")}</Field>
            <Field label="Grid standard selected now">{troubleshoot.gridStandard}</Field>
            <Field label="Checked on site by">{contact(troubleshoot.technicianName, troubleshoot.technicianPhone, troubleshoot.technicianEmail)}</Field>
            <Field label="End user">{contact(troubleshoot.endUserName, troubleshoot.endUserPhone, troubleshoot.endUserEmail)}</Field>
          </DetailCard>

          <DetailCard title="Installer comments" icon={MessageSquareTextIcon} tone="blue" single>
            <Field label="Comments">
              {troubleshoot.installerComments.length > 0 && (
                <ol className="list-decimal space-y-1 pl-5">
                  {troubleshoot.installerComments.map((comment, index) => (
                    <li key={index} className="whitespace-pre-line">
                      {comment}
                    </li>
                  ))}
                </ol>
              )}
            </Field>
            {status === "cancelled" && <Field label="Reason it was cancelled">{troubleshoot.cancelReason}</Field>}
          </DetailCard>
        </div>

        <div className="space-y-5">
          <DetailCard title="Customer" icon={UserIcon} tone="teal" single>
            {troubleshoot.customer ? (
              <>
                <Field label="Customer">
                  <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${troubleshoot.customer.id}`}>
                    {troubleshoot.customer.code}
                  </DocumentLink>{" "}
                  {troubleshoot.customer.name}
                </Field>
                <Field label="Phone">{phoneLinks(troubleshoot.customer.phones)}</Field>
                <Field label="Email">{emailLink(troubleshoot.customer.email)}</Field>
              </>
            ) : (
              <>
                <Field label="Name">{troubleshoot.customerName}</Field>
                <Field label="Phone">{phoneLinks(troubleshoot.customerPhone ? [troubleshoot.customerPhone] : [])}</Field>
                <Field label="Email">{emailLink(troubleshoot.customerEmail)}</Field>
              </>
            )}
            <Field label="Sold on">
              {troubleshoot.oldInvoiceNumber &&
                (troubleshoot.oldInvoiceId ? (
                  <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${troubleshoot.oldInvoiceId}`}>
                    {troubleshoot.oldInvoiceNumber}
                  </DocumentLink>
                ) : (
                  <span className="font-mono">{troubleshoot.oldInvoiceNumber}</span>
                ))}
            </Field>
          </DetailCard>

          {troubleshoot.invoices.length > 0 && (
            <DetailCard title="Warranty invoice" icon={ShieldCheckIcon} tone="blue" single>
              <Field label={troubleshoot.invoices.length === 1 ? "Invoice" : "Invoices"}>
                <ul className="space-y-1">
                  {troubleshoot.invoices.map((invoice) => (
                    <li key={invoice.id}>
                      <DocumentLink permission="WARRANTY_INVOICES.VIEW" to={`/warranty-invoices/${invoice.id}`}>
                        {invoiceNumberOf(invoice)}
                      </DocumentLink>
                      <span className="text-muted-foreground">
                        {" "}
                        · {invoiceStatusLabels[invoice.status]} · {format.money(invoice.grandTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Field>
              <Field label="Faulty unit received">{troubleshoot.faultyUnitReceived ? "Yes" : "No"}</Field>
              <Field label="Signed letter received">{troubleshoot.letterReceived ? "Yes" : "No"}</Field>
            </DetailCard>
          )}

          {troubleshoot.emailSentAt && (
            <DetailCard title="Replacement email" icon={MailIcon} tone="amber" single>
              <Field label="Sent">
                {format.dateTime(troubleshoot.emailSentAt)}
                {troubleshoot.emailSender && ` by ${troubleshoot.emailSender.name}`}
              </Field>
              <Field label="To">{emailLink(troubleshoot.emailTo)}</Field>
              <Field label="Copied to">{troubleshoot.emailCc.join(", ")}</Field>
              <Field label="Subject">{troubleshoot.emailSubject}</Field>
            </DetailCard>
          )}

          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="TS number">
              <span className="font-mono">{number}</span>
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Reported">{format.dateTime(troubleshoot.reportedAt)}</Field>
            <Field label="Created">
              {format.dateTime(troubleshoot.createdAt)}
              {troubleshoot.creator && ` by ${troubleshoot.creator.name}`}
            </Field>
            {troubleshoot.confirmedAt && (
              <Field label="Replacement confirmed">
                {format.dateTime(troubleshoot.confirmedAt)}
                {troubleshoot.confirmer && ` by ${troubleshoot.confirmer.name}`}
              </Field>
            )}
            {troubleshoot.cancelledAt && (
              <Field label="Cancelled">
                {format.dateTime(troubleshoot.cancelledAt)}
                {troubleshoot.canceller && ` by ${troubleshoot.canceller.name}`}
              </Field>
            )}
          </DetailCard>

          <HistoryCard events={troubleshoot.events} />
        </div>
      </div>
    </div>
  )
}

// Confirm Replacement: the manufacturer approved it. Its claim or RMA number is kept when it gave one.
function ConfirmReplacementButton({ troubleshoot }: { troubleshoot: Troubleshoot }) {
  const confirm = useConfirmReplacement()
  const [open, setOpen] = useState(false)
  const [reference, setReference] = useState("")
  const changeOpen = (next: boolean) => {
    if (!next) setReference("")
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <TopBarButton tone="main" icon={BadgeCheckIcon} label="Confirm Replacement" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirm the replacement of {troubleshoot.troubleshootNumber}?</DialogTitle>
          <DialogDescription>The manufacturer approved replacing the unit. Next, the customer is emailed the acceptance letter.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="manufacturer-reference">Manufacturer's claim or RMA number</Label>
          <Input id="manufacturer-reference" value={reference} maxLength={100} placeholder="e.g. RMA-2026-00412" onChange={(event) => setReference(event.target.value)} />
          <p className="text-xs text-muted-foreground">Leave it empty if the manufacturer didn't give one.</p>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button
            disabled={confirm.isPending}
            onClick={() => confirm.mutate({ id: troubleshoot.id, manufacturerReference: reference.trim() || null }, { onSuccess: () => changeOpen(false) })}
          >
            Confirm Replacement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The same rule as the server: more than 0, at most 2 decimals.
const FEE_PATTERN = /^\d+(\.\d{1,2})?$/

// The fee the customer pays for the claim, without VAT; or none.
function FeeButton({ troubleshoot }: { troubleshoot: Troubleshoot }) {
  const setFee = useSetFee()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const typed = amount.trim()
  const problem = typed === "" ? null : !FEE_PATTERN.test(typed) ? "Enter an amount, e.g. 2500 or 2500.50" : Number(typed) <= 0 ? "A fee is more than 0" : null
  const changeOpen = (next: boolean) => {
    setAmount(next && troubleshoot.fee !== null ? String(troubleshoot.fee) : "")
    setOpen(next)
  }
  const save = (fee: number | null) => setFee.mutate({ id: troubleshoot.id, fee }, { onSuccess: () => changeOpen(false) })

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <TopBarButton icon={ReceiptIcon} label={troubleshoot.fee === null ? "Set fee" : "Change fee"} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fee for {troubleshoot.troubleshootNumber}</DialogTitle>
          <DialogDescription>What the customer pays for the warranty claim, without VAT. Leave it unset when there is no fee.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="fee">Fee (without VAT)</Label>
          <Input id="fee" inputMode="decimal" value={amount} placeholder="e.g. 2500" aria-invalid={problem !== null} onChange={(event) => setAmount(event.target.value)} />
          {problem && <p className="text-sm text-destructive">{problem}</p>}
        </div>
        <DialogFooter>
          {troubleshoot.fee !== null && (
            <Button variant="outline" className="text-destructive sm:mr-auto" disabled={setFee.isPending} onClick={() => save(null)}>
              Remove fee
            </Button>
          )}
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button disabled={setFee.isPending || typed === "" || problem !== null} onClick={() => save(Number(typed))}>
            Save fee
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The claim as the team posts it in the manufacturer's WhatsApp group: shown to check or change, then copied.
function WhatsAppButton({ troubleshoot }: { troubleshoot: Troubleshoot }) {
  const [message, setMessage] = useState("")
  const [copied, setCopied] = useState(false)
  const copy = () =>
    navigator.clipboard.writeText(message).then(
      () => {
        setCopied(true)
        toast.success("Copied the WhatsApp message")
      },
      () => toast.error("Could not copy: select the message and copy it yourself"),
    )

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) setMessage(whatsAppMessage(troubleshoot))
        setCopied(false)
      }}
    >
      <DialogTrigger asChild>
        <TopBarButton icon={MessageCircleIcon} label="WhatsApp message" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>WhatsApp message</DialogTitle>
          <DialogDescription>Check it, change it if needed, then copy it into the manufacturer's group.</DialogDescription>
        </DialogHeader>
        <Textarea rows={8} aria-label="Message" className="font-mono text-sm" value={message} onChange={(event) => setMessage(event.target.value)} />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
          <Button onClick={() => void copy()}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Copied" : "Copy message"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The claim's history, newest first: each step, who and when, and its detail (the reason, the address, the fee).
function HistoryCard({ events }: { events: TroubleshootEvent[] }) {
  const format = useFormat()
  const detailOf = (event: TroubleshootEvent) => {
    // The server's amount as text ("2500.00"), or "No fee" when it was removed.
    if (event.action === "feeSet" && event.detail !== null && Number.isFinite(Number(event.detail))) return `${format.money(Number(event.detail))} without VAT`
    if (event.action === "emailSent") return event.detail && `To ${event.detail}`
    return event.detail
  }
  return (
    <DetailCard title="History" icon={HistoryIcon} tone="amber" single>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
      ) : (
        <ol className="space-y-3">
          {events.toReversed().map((event) => {
            const detail = detailOf(event)
            return (
              <li key={event.id} className="text-sm">
                <p className="font-medium">{eventLabels[event.action]}</p>
                <p className="text-xs text-muted-foreground">
                  {format.dateTime(event.createdAt)}
                  {event.creator && ` by ${event.creator.name}`}
                </p>
                {detail && <p className="mt-0.5 whitespace-pre-line">{detail}</p>}
              </li>
            )
          })}
        </ol>
      )}
    </DetailCard>
  )
}

// A check that may not have been made: its answer in words, or nothing.
const yesNo = (value: boolean | null, yes: string, no: string) => (value === null ? null : value ? yes : no)

const ledsOn = (troubleshoot: Troubleshoot) =>
  [troubleshoot.ledPower && "Power", troubleshoot.ledOperation && "Operation", troubleshoot.ledAlarm && "Alarm"].filter(Boolean).join(", ") || "None"

// Readings that were taken, as "L1 230 V · L2 231 V"; nothing when none were.
function readings(values: [string, string | null][]) {
  const taken = values.filter(([, value]) => value)
  if (taken.length === 0) return null
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {taken.map(([label, value]) => (
        <span key={label}>
          <span className="text-muted-foreground">{label}</span> {value}
        </span>
      ))}
    </span>
  )
}

function contact(name: string | null, phone: string | null, email: string | null) {
  if (!name && !phone && !email) return null
  return (
    <span className="flex flex-col">
      {name && <span>{name}</span>}
      {phone && phoneLinks([phone])}
      {email && emailLink(email)}
    </span>
  )
}

function phoneLinks(phones: string[]) {
  if (phones.length === 0) return null
  return phones.map((phone, index) => (
    <span key={phone}>
      {index > 0 && ", "}
      <a href={`tel:${phone}`} className="text-primary hover:underline">
        {phone}
      </a>
    </span>
  ))
}

function emailLink(email: string | null) {
  return (
    email && (
      <a href={`mailto:${email}`} className="text-primary hover:underline">
        {email}
      </a>
    )
  )
}
