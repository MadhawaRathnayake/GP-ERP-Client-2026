import { Suspense, useEffect, useState } from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"

import { loginPath, useMe } from "@/app/auth"
import { Sidebar } from "@/app/layout/Sidebar"
import { useLiveEvents } from "@/app/liveEvents"
import { allMasterLists, useMasterData } from "@/app/masterData"
import { TopBar } from "@/app/layout/TopBar"
import { nextScene, sceneBlur, scenes, useAppearance, type Scene } from "@/app/theme"
import { PageLoader } from "@/components/PageLoader"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/http"
import { cn } from "@/lib/utils"

const STORAGE_KEY = "sidebar-collapsed"
const SCENE_SECONDS = 15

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

  // The background scene (profile menu). The one before stays under the new one while it fades in.
  const { scene, autoScene } = useAppearance()
  const [shown, setShown] = useState<{ scene: Scene; previous: Scene | null }>({ scene, previous: null })
  if (shown.scene !== scene) setShown({ scene, previous: shown.scene })
  useEffect(() => {
    if (!autoScene) return
    // Fetched ahead, so the next one is ready to fade in (each is a few hundred bytes).
    new Image().src = sceneBlur(scenes[(scenes.indexOf(scene) + 1) % scenes.length])
    const timer = setTimeout(nextScene, SCENE_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [autoScene, scene])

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
      {/* Over index.css's fixed `--app-bg` layer (painted first): the scene, crossfading, under a wash of the theme. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-1">
        <SceneImages {...shown} />
        <div className="absolute inset-0 bg-background/88" />
      </div>
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
      <div className={cn("h-full py-2 pr-2 pl-14 transition-[padding]", !collapsed && "md:pl-56")}>
        {/* The page sits on a card that fills the window and scrolls inside, so the sidebar and the background (index.css
            `--app-bg`) stay put around it. */}
        <div className="relative h-full overflow-y-auto rounded-2xl bg-background shadow-card">
          {/* A faint band of the scene across the top of the card; it scrolls away with the page. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-64 opacity-45 [mask-image:linear-gradient(to_bottom,black,transparent)] dark:opacity-20"
          >
            <SceneImages {...shown} />
          </div>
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

// The scene's tiny pre-blurred picture fading in over the one before (the login page's crossfade).
function SceneImages({ scene, previous }: { scene: Scene; previous: Scene | null }) {
  return (
    <>
      {previous && <img src={sceneBlur(previous)} alt="" className="absolute inset-0 size-full object-cover" />}
      <img
        key={scene.file}
        src={sceneBlur(scene)}
        alt=""
        // No fade for the first scene: the app opens with its background already there.
        className={cn(
          "absolute inset-0 size-full object-cover",
          previous && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-[2500ms]",
        )}
      />
    </>
  )
}
