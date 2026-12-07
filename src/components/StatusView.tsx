import { ArrowLeftIcon, FileQuestionIcon, HomeIcon, LockIcon, SettingsIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react"
import { Link, useLocation, useNavigate } from "react-router-dom"

import { useCan } from "@/app/auth"
import { homePage } from "@/app/layout/navigation"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/http"

interface StatusViewProps {
  icon: LucideIcon
  code: string
  title: string
  description: string
}

// Full-page message with a way back: "Go back" (when there is history) and a link to the user's first screen.
function StatusView({ icon: Icon, code, title, description }: StatusViewProps) {
  const can = useCan()
  const navigate = useNavigate()
  // "default" means this is the first page opened in the tab, so there is nothing to go back to.
  const canGoBack = useLocation().key !== "default"
  const home = homePage(can)

  return (
    <div className="flex min-h-[60svh] flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-muted">
        <Icon className="size-8 text-muted-foreground" />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">{code}</p>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {canGoBack && (
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeftIcon />
            Go back
          </Button>
        )}
        {home && (
          <Button asChild>
            <Link to={home.to}>
              <HomeIcon />
              Go to {home.label}
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <StatusView
      icon={FileQuestionIcon}
      code="404"
      title="Page not found"
      description="The page or record you are looking for does not exist, or it may have been removed."
    />
  )
}

export function NoAccessPage() {
  return (
    <StatusView
      icon={LockIcon}
      code="403"
      title="You don't have access to this page"
      description="Your role does not include this screen. Ask an administrator if you need it."
    />
  )
}

interface SetupNeededProps {
  // What the user can't do until an admin sets it up, e.g. "create a quotation".
  blocks: string
  // The list's name as Admin → Dropdowns shows it, e.g. "Sales manager on quotations".
  list: string
  // Why there is nobody to pick, when it isn't that nobody was added to the list.
  reason?: string
  // Inside a dialog or form, instead of in place of the whole page.
  inline?: boolean
}

// A screen that needs a list an admin sets up (Admin → Dropdowns) which has nobody in it. Says plainly what is blocked
// and what to do: an admin who can change the list gets a button to it, everyone else is asked to contact one.
export function SetupNeeded({ blocks, list, reason, inline }: SetupNeededProps) {
  const can = useCan()
  const canFix = can("DROPDOWNS.EDIT")
  const title = `You can't ${blocks} yet`
  const why = reason ?? `Nobody has been added to the "${list}" list.`
  const next = canFix
    ? `Add the right people to "${list}" in Admin → Dropdowns.`
    : `Please ask your administrator to add the right people to "${list}" in Admin → Dropdowns.`
  const fix = canFix && (
    <Button asChild size={inline ? "sm" : "default"}>
      <Link to="/admin?section=dropdowns">
        <SettingsIcon />
        Open Admin → Dropdowns
      </Link>
    </Button>
  )

  if (inline) {
    return (
      <div role="alert" className="flex gap-3 rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-sm">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-chart-3" />
        <div className="space-y-2">
          <p className="font-medium">{title}</p>
          <p>
            {why} {next}
          </p>
          {fix}
        </div>
      </div>
    )
  }
  return (
    <div role="alert" className="flex min-h-[60svh] flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-chart-3/15">
        <TriangleAlertIcon className="size-8 text-chart-3" />
      </div>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {why} {next}
        </p>
      </div>
      {fix}
    </div>
  )
}

// A failed detail query: Not Found for a missing record, otherwise the server's message (plus its request id on a server error).
export function QueryError({ error }: { error: Error }) {
  if (error instanceof ApiError && error.code === "NOT_FOUND") return <NotFoundPage />
  return (
    <p className="text-sm text-destructive">
      {error.message}
      {error instanceof ApiError && error.status >= 500 && error.requestId && ` (request id ${error.requestId})`}
    </p>
  )
}
