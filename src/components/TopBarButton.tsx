import type { DocumentProps } from "@react-pdf/renderer"
import { useState, type ComponentProps, type MouseEvent, type ReactElement } from "react"
import { ArrowLeftIcon, CircleAlertIcon, DatabaseIcon, DownloadIcon, EyeIcon, PencilIcon, type LucideIcon } from "lucide-react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { searchLimits, type AdvancedSearch } from "@/lib/listParams"

const variants = { main: "positive", soft: "soft", danger: "destructive" } as const

interface TopBarButtonProps extends Omit<ComponentProps<typeof Button>, "variant" | "children" | "asChild"> {
  icon: LucideIcon
  label: string
  // main: the page's one next step (green tint) · soft: every other action · danger: delete, cancel, reject.
  tone?: keyof typeof variants
  // Makes it a link.
  to?: string
}

// Every button in the top bar. On phones only the icon shows; the label stays as its accessible name.
// Spreads the rest of its props onto the button, so it works as a dialog's trigger (`<DialogTrigger asChild>`).
export function TopBarButton({ icon: Icon, label, tone = "soft", to, ...props }: TopBarButtonProps) {
  const content = (
    <>
      <Icon />
      <span className="hidden sm:inline">{label}</span>
    </>
  )
  return to ? (
    <Button variant={variants[tone]} aria-label={label} asChild {...props}>
      <Link to={to}>{content}</Link>
    </Button>
  ) : (
    <Button variant={variants[tone]} aria-label={label} {...props}>
      {content}
    </Button>
  )
}

// The first thing in the top bar on every page below a list. Returns to the page the user came from; opened from a
// link or a reload, it goes to `to`, named by `label` ("Quotations", "QT-0012").
export function BackButton({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate()
  const cameFromAnotherPage = useLocation().key !== "default"
  const shownLabel = cameFromAnotherPage ? "Back" : label

  const goBack = (event: MouseEvent) => {
    if (!cameFromAnotherPage || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    navigate(-1)
  }

  return (
    <Button variant="ghost" aria-label={cameFromAnotherPage ? "Back" : `Back to ${label}`} asChild>
      <Link to={to} onClick={goBack}>
        <ArrowLeftIcon />
        <span className="hidden sm:inline">{shownLabel}</span>
      </Link>
    </Button>
  )
}

// A document list's "Advanced search" (useAdvancedSearch), once the search box has a word of 3 characters, with a ✎
// that picks how many matches it brings. Stays while the results show, so the number can be raised.
export function AdvancedSearchButton({ search }: { search: AdvancedSearch }) {
  if (!search.canStart && !search.active) return null
  return (
    <div className="flex">
      <TopBarButton
        icon={DatabaseIcon}
        label="Advanced search"
        aria-pressed={search.active}
        className="rounded-r-none"
        onClick={search.start}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="soft"
            size="icon"
            className="rounded-l-none border-l border-background"
            aria-label={`Advanced search brings up to ${search.limit.toLocaleString()} matches: change`}
          >
            <PencilIcon className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Bring up to</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={String(search.limit)} onValueChange={(value) => search.setLimit(Number(value))}>
            {searchLimits.map((limit) => (
              <DropdownMenuRadioItem key={limit} value={String(limit)}>
                {limit.toLocaleString()} matches
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

// How much of a document list is on this computer, at the right end of the top bar (next to the profile menu), so it's
// always seen: "1,318 of 28,585 invoices". Hovering or focusing the (!) tells the whole story. Nothing until both are known.
export function ListWindowInfo({ loaded, total, label }: { loaded?: number; total?: number; label: string }) {
  if (loaded === undefined || total === undefined) return null
  return (
    <div className="group relative ml-auto flex items-center gap-1.5 text-sm text-muted-foreground">
      <span>
        <span className="font-medium text-foreground">{loaded.toLocaleString()}</span> of {total.toLocaleString()} {label}
      </span>
      <button
        type="button"
        aria-label={`About the ${label} on this computer`}
        className="rounded-full text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CircleAlertIcon className="size-4" />
      </button>
      <div
        role="tooltip"
        className="invisible absolute top-full right-0 z-20 mt-2 w-80 space-y-2 rounded-md border bg-popover p-3 text-popover-foreground opacity-0 shadow-card transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        <p>
          <span className="font-medium">{loaded.toLocaleString()}</span> of the {total.toLocaleString()} {label} are
          downloaded to this computer: those made in the last 3 months, and older ones still open. Searching and sorting
          them is instant.
        </p>
        <p>
          You can still search all {total.toLocaleString()} {label}: type at least 3 characters in the search box and
          press <span className="font-medium">Advanced search</span>.
        </p>
      </div>
    </div>
  )
}

// "Preview PDF" and "Download PDF" for a document page (quotation, invoice, IR, PO, GRN). `document` imports the page's
// PDF file and returns its <Document>; it and the PDF library load only when a button is clicked, so the large library
// never loads just to open a page. The preview uses the browser's own PDF viewer.
// `name` labels the pair when a page has more than one document ("Preview customer copy").
export function PdfButtons({
  fileName: givenName,
  document: load,
  name = "PDF",
  disabledReason,
}: {
  fileName: string
  document: () => Promise<ReactElement<DocumentProps>>
  name?: string
  // Why the PDF can't be made now (e.g. too many rows for the browser): disables both buttons and shows a "!" with this.
  disabledReason?: string
}) {
  // A name ending in a full stop ("… (Pvt) Ltd.") would give "Ltd..pdf".
  const fileName = givenName.replace(/\.+\.pdf$/i, ".pdf")
  const [busy, setBusy] = useState<"preview" | "download" | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const run = async (action: "preview" | "download") => {
    setBusy(action)
    try {
      const [{ pdf }, element] = await Promise.all([import("@react-pdf/renderer"), load()])
      const url = URL.createObjectURL(await pdf(element).toBlob())
      if (action === "preview") {
        setPreviewUrl(url)
      } else {
        const link = document.createElement("a")
        link.href = url
        link.download = fileName
        link.click()
        // Give the browser a moment to start the download before the file is let go.
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
    } catch (error) {
      toast.error(`Could not make the PDF: ${error instanceof Error ? error.message : "unknown error"}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <TopBarButton
        icon={EyeIcon}
        label={busy === "preview" ? "Preparing…" : `Preview ${name}`}
        disabled={busy !== null || disabledReason !== undefined}
        onClick={() => void run("preview")}
      />
      <TopBarButton
        icon={DownloadIcon}
        label={busy === "download" ? "Preparing…" : `Download ${name}`}
        disabled={busy !== null || disabledReason !== undefined}
        onClick={() => void run("download")}
      />
      {disabledReason && (
        // The same hover / focus box as ListWindowInfo above.
        <div className="group relative flex items-center">
          <button
            type="button"
            aria-label={`Why the ${name} is off`}
            className="rounded-full text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CircleAlertIcon className="size-5" />
          </button>
          <div
            role="tooltip"
            className="invisible absolute top-full left-0 z-20 mt-2 w-80 rounded-md border bg-popover p-3 text-sm text-popover-foreground opacity-0 shadow-card transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
          >
            {disabledReason}
          </div>
        </div>
      )}
      <Dialog
        open={previewUrl !== null}
        onOpenChange={(open) => {
          if (open || !previewUrl) return
          URL.revokeObjectURL(previewUrl)
          setPreviewUrl(null)
        }}
      >
        <DialogContent className="flex h-[90vh] flex-col sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{fileName}</DialogTitle>
            <DialogDescription>As it prints and downloads.</DialogDescription>
          </DialogHeader>
          {previewUrl && <iframe src={previewUrl} title={fileName} className="min-h-0 w-full flex-1 rounded-md border" />}
        </DialogContent>
      </Dialog>
    </>
  )
}
