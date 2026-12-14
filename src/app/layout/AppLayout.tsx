import { Suspense, useState } from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"

import { loginPath, useMe } from "@/app/auth"
import { Sidebar } from "@/app/layout/Sidebar"
import { useLiveEvents } from "@/app/liveEvents"
import { allMasterLists, useMasterData } from "@/app/masterData"
import { TopBar } from "@/app/layout/TopBar"
import { PageLoader } from "@/components/PageLoader"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/http"
import { cn } from "@/lib/utils"

const STORAGE_KEY = "sidebar-collapsed"

// Storage can be unavailable (private mode, blocked site data); the sidebar then just starts expanded.
function readCollapsed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true"
  } catch {
    return false
  }
}

// Every page inside the layout needs a signed-in user; without one it goes to /login and comes back afterwards.
export function AppLayout() {
  const me = useMe()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  useLiveEvents()
  // Starts loading customers, suppliers and products in the background; nothing here waits for them.
  useMasterData(allMasterLists)

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      try {
        localStorage.setItem(STORAGE_KEY, String(!current))
      } catch {
        // Not remembered across reloads; nothing else to do.
      }
      return !current
    })
  }

  if (me.isPending) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <PageLoader />
      </div>
    )
  }
  // Only 401 means "signed out"; server errors and an unreachable server show a retry instead.
  if (me.error instanceof ApiError && me.error.status === 401) {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />
  }
  if (me.isError) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-destructive">Could not load your account: {me.error.message}</p>
        <Button variant="outline" size="sm" onClick={() => void me.refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="h-svh">
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
      <div className={cn("h-full py-2 pr-2 pl-14 transition-[padding]", !collapsed && "md:pl-56")}>
        {/* The page sits on a card that fills the window and scrolls inside, so the sidebar and the background (index.css
            `--app-bg`) stay put around it. */}
        <div className="relative h-full overflow-y-auto rounded-2xl bg-background shadow-xl ring-1 ring-border dark:shadow-black/60">
          <TopBar />
          <main className="relative p-4 md:p-6">
            {/* Shown only while the first page opened downloads; later, the current page stays until the next is ready. */}
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  )
}
