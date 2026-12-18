import {
  BadgeCheckIcon,
  BanIcon,
  CheckIcon,
  CopyIcon,
  HistoryIcon,
  MailIcon,
  MessageCircleIcon,
  PencilIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { useCan, useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailCard, DetailSkeleton } from "@/components/DetailCard"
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
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { invoiceNumberOf, statusLabels as invoiceStatusLabels } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"

import { useCancelTroubleshoot, useConfirmReplacement, useDeleteTroubleshoot, useSetFee, useTroubleshoot } from "./api"
import {
  allows,
  claimLifecycle,
  eventLabels,
  gridPhaseLabels,
  gridSystemLabels,
  liveInvoiceOf,
  statusLabels,
  whatsAppMessage,
  type Troubleshoot,
  type TroubleshootEvent,
} from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"

const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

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
  // While it has a warranty invoice that isn't cancelled, editing, the fee and the cancel go through that invoice (the
  // server refuses them here too).
  const liveInvoice = liveInvoiceOf(troubleshoot)
  // Sent once; again only by someone who may resend it (plan D28).
  const emailed = troubleshoot.emailSentAt !== null
  // Who did it and when, e.g. "9 Nov 2026, 10:15 by Nimal".
  const when = (at: string, by: { name: string } | null) => `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}`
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
                  navigate("/troubleshoots", { replace: true })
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Troubleshoot {number}</h1>
        <div className="flex flex-wrap gap-2">
          {troubleshoot.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
          <StatusPill tone={statusTones[status]} dot>
            {statusLabels[status]}
          </StatusPill>
        </div>
      </div>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={claimLifecycle(troubleshoot)} label={statusLabels[status]} />
      </Card>

      {/* Laid out like the printed TS form: its numbered boxes, the failure table, then the remarks and technical details. */}
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, status === "cancelled" ? "bg-destructive" : status === "inProgress" ? "bg-status-open" : "bg-status-confirmed")}>
          <div className={backCardFadeClass} />
        </div>

        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-xs sm:p-8">
            <div className="overflow-x-auto">
              <div className="min-w-[44rem] border border-foreground/60">
                <div className="flex items-center justify-between border-b border-foreground/60 px-3 py-3">
                  <h2 className="text-sm font-semibold tracking-wide">
                    TROUBLESHOOTING PROCEDURES <span className="font-normal text-muted-foreground">/ {number}</span>
                  </h2>
                  <img src="/document-logo.png" alt="Gunda Power" className="w-32" />
                </div>
                <div className="grid grid-cols-4 [&>div]:border-b [&>div]:border-foreground/30 [&>div:not(:nth-child(4n))]:border-r">
                  <Box label="1.0 Report Date">{format.date(troubleshoot.reportedAt)}</Box>
                  <Box label="1.1 Installation Date">{format.date(troubleshoot.installationDate)}</Box>
                  <Box label="1.2 Installer Company Name">{troubleshoot.installerName}</Box>
                  <Box label="1.3 Distributor Company Name">{troubleshoot.distributorName}</Box>
                  <Box label="2.0 Model Type">
                    {troubleshoot.product && <span className="block font-medium">{troubleshoot.product.sku}</span>}
                    {troubleshoot.model}
                  </Box>
                  <Box label="2.1 Serial Number">
                    {troubleshoot.serialItemId ? (
                      <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${troubleshoot.serialItemId}`}>
                        {troubleshoot.serialNumber}
                      </DocumentLink>
                    ) : (
                      troubleshoot.serialNumber && <span className="font-mono">{troubleshoot.serialNumber}</span>
                    )}
                  </Box>
                  <Box label="2.2 Invoice Number">
                    {troubleshoot.oldInvoiceNumber ? (
                      troubleshoot.oldInvoiceId ? (
                        <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${troubleshoot.oldInvoiceId}`}>
                          {troubleshoot.oldInvoiceNumber}
                        </DocumentLink>
                      ) : (
                        troubleshoot.oldInvoiceNumber
                      )
                    ) : (
                      troubleshoot.isNonGp && "Non-GP"
                    )}
                  </Box>
                  <Box label="2.3 Error shown on the display">{troubleshoot.errorDisplay}</Box>
                  <Box label="3.0 Country">{troubleshoot.country}</Box>
                  <Box label="3.1 City">{troubleshoot.city}</Box>
                  <Box label="3.2 Software version">{troubleshoot.softwareVersion}</Box>
                  <Box label="3.3 Grid standard selected now">{troubleshoot.gridStandard}</Box>
                </div>

                <p className="border-b border-foreground/30 px-3 py-2 font-semibold">Failure Description</p>
                <table className="w-full [&_td]:border-foreground/30 [&_td]:px-3 [&_td]:py-1.5 [&_td]:align-top [&_tr]:border-b [&_tr]:border-foreground/30">
                  <colgroup>
                    <col className="w-1/4" />
                    <col className="w-1/4" />
                    <col className="w-1/4" />
                    <col className="w-1/4" />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="border-r font-medium">Error Code</td>
                      <td className="border-r">{troubleshoot.errorCode}</td>
                      <td className="border-r font-medium">Error Message</td>
                      <td>{troubleshoot.errorMessage}</td>
                    </tr>
                    <tr>
                      <td className="border-r font-medium">LED Light Status</td>
                      <td className="border-r">
                        <Ticked on={troubleshoot.ledPower}>Power</Ticked>
                        <Ticked on={troubleshoot.ledOperation}>Operation</Ticked>
                        <Ticked on={troubleshoot.ledAlarm}>Alarm</Ticked>
                      </td>
                      <td className="border-r font-medium">Display Status</td>
                      <td>
                        <span className="flex gap-4">
                          <Ticked on={troubleshoot.displayOn === true}>On</Ticked>
                          <Ticked on={troubleshoot.displayOn === false}>Off</Ticked>
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r font-medium">Ac Voltage</td>
                      <td className="border-r">
                        <Reading label="L1">{troubleshoot.acVoltageL1}</Reading>
                        <Reading label="L2">{troubleshoot.acVoltageL2}</Reading>
                        <Reading label="L3">{troubleshoot.acVoltageL3}</Reading>
                        <Reading label="NPE">{troubleshoot.acVoltageNPe}</Reading>
                      </td>
                      <td className="border-r font-medium">Grid Connection Type</td>
                      <td>
                        <span className="grid grid-cols-2 gap-x-3">
                          <Ticked on={troubleshoot.gridPhase === "single"}>{gridPhaseLabels.single}</Ticked>
                          <Ticked on={troubleshoot.gridPhase === "three"}>{gridPhaseLabels.three}</Ticked>
                          <Ticked on={troubleshoot.gridSystem === "TT"}>{gridSystemLabels.TT}</Ticked>
                          <Ticked on={troubleshoot.gridSystem === "TN"}>{gridSystemLabels.TN}</Ticked>
                          <Ticked on={troubleshoot.gridSystem === "IT"}>{gridSystemLabels.IT}</Ticked>
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r font-medium">Pv Voltage</td>
                      <td className="border-r">
                        <Reading label="DC1">{troubleshoot.pvVoltageDc1}</Reading>
                        <Reading label="DC2">{troubleshoot.pvVoltageDc2}</Reading>
                        <Reading label="DC3">{troubleshoot.pvVoltageDc3}</Reading>
                        <Reading label="DC4">{troubleshoot.pvVoltageDc4}</Reading>
                      </td>
                      {/* Not on the paper form: checked on the claim form here. */}
                      <td className="border-r font-medium">DC insulation (ISO) check</td>
                      <td>{yesNo(troubleshoot.dcInsulationOk, "Passed", "Failed") ?? "-"}</td>
                    </tr>
                    {(troubleshoot.batteryVoltage || troubleshoot.batteryCellVoltages.length > 0) && (
                      <tr>
                        <td className="border-r font-medium">Battery Voltage</td>
                        <td className="border-r">{troubleshoot.batteryVoltage ?? "-"}</td>
                        <td className="border-r font-medium">Faulty Cell Voltages</td>
                        <td>
                          {troubleshoot.batteryCellVoltages.length > 0
                            ? troubleshoot.batteryCellVoltages.map(({ cell, voltage }) => (
                                <Reading key={cell} label={`Cell ${cell}`}>
                                  {voltage}
                                </Reading>
                              ))
                            : "-"}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="border-b border-foreground/60 px-3 py-3">
                  <p className="mb-2 font-semibold">Fault Descriptions / Remarks</p>
                  {troubleshoot.installerComments.length > 0 ? (
                    <ol className="space-y-1.5">
                      {troubleshoot.installerComments.map((comment, index) => (
                        <li key={index} className="whitespace-pre-line">
                          {index + 1}. {comment}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-muted-foreground">None recorded.</p>
                  )}
                </div>
                <div className="px-3 py-3">
                  <p className="mb-2 text-center font-semibold underline">Technical Details</p>
                  <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5">
                    <dt className="font-medium">Technician Name :</dt>
                    <dd>{troubleshoot.technicianName || "-"}</dd>
                    <dt className="font-medium">Contact Number :</dt>
                    <dd>{phoneLinks(troubleshoot.technicianPhone ? [troubleshoot.technicianPhone] : []) ?? "-"}</dd>
                    <dt className="font-medium">Email :</dt>
                    <dd>{emailLink(troubleshoot.technicianEmail) || "-"}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* What the printed form leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">{statusLabels[status]}</Info>
          <Info label="Customer">
            {troubleshoot.customer ? (
              <>
                <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${troubleshoot.customer.id}`}>
                  {troubleshoot.customer.code}
                </DocumentLink>{" "}
                {troubleshoot.customer.name}
                <span className="block">{phoneLinks(troubleshoot.customer.phones)}</span>
                <span className="block">{emailLink(troubleshoot.customer.email)}</span>
              </>
            ) : (
              <>
                {troubleshoot.customerName}
                <span className="block">{phoneLinks(troubleshoot.customerPhone ? [troubleshoot.customerPhone] : [])}</span>
                <span className="block">{emailLink(troubleshoot.customerEmail)}</span>
              </>
            )}
          </Info>
          <Info label="End user">{contact(troubleshoot.endUserName, troubleshoot.endUserPhone, troubleshoot.endUserEmail)}</Info>
          <Info label="Manufacturer ref.">{troubleshoot.manufacturerReference}</Info>
          {/* Once invoiced, the invoice's figure (its fee may differ from the claim's, plan §5.2). */}
          {liveInvoice ? (
            <Info label="Warranty invoice total">{format.money(liveInvoice.grandTotal)}</Info>
          ) : (
            <Info label="Fee (without VAT)">{troubleshoot.fee === null ? "No fee" : format.money(troubleshoot.fee)}</Info>
          )}
          {troubleshoot.invoices.length > 0 && (
            <>
              <Info label={troubleshoot.invoices.length === 1 ? "Warranty invoice" : "Warranty invoices"}>
                {troubleshoot.invoices.map((invoice) => (
                  <span key={invoice.id} className="block">
                    <DocumentLink permission="WARRANTY_INVOICES.VIEW" to={`/warranty-invoices/${invoice.id}`}>
                      {invoiceNumberOf(invoice)}
                    </DocumentLink>
                    <span className="text-muted-foreground">
                      {" "}
                      · {invoiceStatusLabels[invoice.status]} · {format.money(invoice.grandTotal)}
                    </span>
                  </span>
                ))}
              </Info>
              <Info label="Faulty unit received">{troubleshoot.faultyUnitReceived ? "Yes" : "No"}</Info>
              <Info label="Signed letter received">{troubleshoot.letterReceived ? "Yes" : "No"}</Info>
            </>
          )}
          {troubleshoot.emailSentAt && (
            <Info label="Replacement email">
              {when(troubleshoot.emailSentAt, troubleshoot.emailSender)}
              <span className="block">To {emailLink(troubleshoot.emailTo)}</span>
              {troubleshoot.emailCc.length > 0 && <span className="block">Copied to {troubleshoot.emailCc.join(", ")}</span>}
              {troubleshoot.emailSubject && <span className="block">{troubleshoot.emailSubject}</span>}
            </Info>
          )}
          <Info label="Branch">{branchName}</Info>
          <Info label="Reported">{format.dateTime(troubleshoot.reportedAt)}</Info>
          <Info label="Created">{when(troubleshoot.createdAt, troubleshoot.creator)}</Info>
          {troubleshoot.confirmedAt && <Info label="Replacement confirmed">{when(troubleshoot.confirmedAt, troubleshoot.confirmer)}</Info>}
          {troubleshoot.cancelledAt && <Info label="Cancelled">{when(troubleshoot.cancelledAt, troubleshoot.canceller)}</Info>}
          {status === "cancelled" && <Info label="Reason it was cancelled">{troubleshoot.cancelReason}</Info>}
        </dl>
      </Card>

      <HistoryCard events={troubleshoot.events} />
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

// One numbered box of the form: its label over the value.
function Box({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="border-b border-foreground/30 px-3 py-1.5 text-center font-semibold">{label}</p>
      <p className="min-h-8 px-3 py-1.5 text-center break-words">{children || "-"}</p>
    </div>
  )
}

// A line of the form with its checkbox, ticked or not.
function Ticked({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("flex size-3.5 items-center justify-center rounded-sm border border-foreground/60", on && "border-primary bg-primary text-primary-foreground")}>
        {on && <CheckIcon className="size-3" />}
      </span>
      {children}
    </span>
  )
}

// A reading's line of the form: its label and the value taken, or a dash.
function Reading({ label, children }: { label: string; children: string | null }) {
  return (
    <span className="flex gap-3">
      <span className="w-10 font-medium">{label}</span>
      {children || <span className="text-muted-foreground">-</span>}
    </span>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children || "-"}</dd>
    </div>
  )
}
