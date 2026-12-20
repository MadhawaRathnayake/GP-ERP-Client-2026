import { zodResolver } from "@hookform/resolvers/zod"
import { MoonIcon, SunIcon } from "lucide-react"
import { useEffect, useLayoutEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { Navigate, useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
import { useLogin, useMe } from "@/app/auth"
import { applyScene, clearScene, scenes, sceneBlur, sceneImage, useAppearance, type Scene } from "@/app/theme"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"

// Only paths inside this app; "//evil.com" or "/\evil.com" would leave the site (open redirect).
function safeRedirect(value: string | null) {
  return value?.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/"
}

// By the time on the user's own computer.
function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

const schema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
})

const SCENE_SECONDS = 15

type LoginValues = z.infer<typeof schema>

export function LoginPage() {
  const me = useMe()
  const login = useLogin()
  const { scene, previous } = useRotatingScene()
  const { mode, setMode } = useAppearance()
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
  const navigate = useNavigate()
  // AppLayout sends signed-out users here with ?redirect=<the page they wanted>; go back there afterwards.
  const [searchParams] = useSearchParams()
  const returnTo = safeRedirect(searchParams.get("redirect"))
  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  })

  if (me.isSuccess) return <Navigate to={returnTo} replace />

  const onSubmit = (values: LoginValues) => {
    login.mutate(values, { onSuccess: () => navigate(returnTo, { replace: true }) })
  }

  return (
    // `data-fade` from the first change on: the first scene's colours show at once, not fading in from the user's theme.
    <div data-ui="login" data-fade={previous ? "" : undefined} className="relative isolate flex min-h-svh overflow-hidden">
      {/* The page behind the glass: the scene's tiny copy stretched (looks blurred), softened by the theme background. */}
      {previous && <img src={sceneBlur(previous)} alt="" aria-hidden className="absolute inset-0 -z-10 size-full object-cover" />}
      <img
        key={scene.file}
        src={sceneBlur(scene)}
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 size-full object-cover motion-safe:animate-in motion-safe:fade-in motion-safe:duration-[2500ms]"
      />
      <div className="absolute inset-0 -z-10 bg-background/40" />
      <div className="hidden flex-1 p-4 lg:flex">
        <figure className="relative m-0 flex-1 overflow-hidden rounded-3xl shadow-card">
          {/* `key` remounts the picture on each change, so the new one fades in over the previous one. */}
          {previous && <img src={sceneImage(previous)} alt="" className="absolute inset-0 size-full object-cover" />}
          <img
            key={scene.file}
            src={sceneImage(scene)}
            alt=""
            decoding="async"
            className="absolute inset-0 size-full object-cover motion-safe:animate-in motion-safe:fade-in motion-safe:duration-[2500ms]"
          />
          <figcaption className="absolute bottom-6 left-6 rounded-2xl bg-card/80 px-5 py-3.5 text-card-foreground">
            <p className="text-lg font-semibold tracking-tight">{greeting()}</p>
            <p className="text-sm text-muted-foreground">{company.name} ERP · {scene.name}</p>
          </figcaption>
        </figure>
      </div>
      <main className="flex w-full p-4 lg:w-[30rem] lg:pl-0">
        <div className="flex w-full flex-col justify-between gap-10 rounded-3xl border border-card/60 bg-card/65 p-8 shadow-card sm:p-10">
          <div className="flex items-center justify-between">
            <img src="/logo.webp" alt={company.name} className="h-10 w-auto dark:hidden" />
            <img src="/logo-dark.png" alt={company.name} className="hidden h-10 w-auto dark:block" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMode(dark ? "light" : "dark")}
              aria-label={dark ? "Use light mode" : "Use dark mode"}
              title={dark ? "Light mode" : "Dark mode"}
            >
              {dark ? <SunIcon /> : <MoonIcon />}
            </Button>
          </div>
          <div className="mx-auto w-full max-w-sm space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
              <p className="text-muted-foreground">Sign in with your GP ERP work email.</p>
            </div>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input type="email" inputMode="email" autoComplete="username" className="h-11 bg-card/70" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <Input type="password" autoComplete="current-password" className="h-11 bg-card/70" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {login.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    {login.error.message}
                  </p>
                )}
                {/* `transition-transform`, not the button's own `transition-all`, which would restart on every frame of the scene's
                    colour fade and make it jump. */}
                <Button type="submit" className="h-11 w-full transition-transform" disabled={login.isPending}>
                  {login.isPending ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            </Form>
          </div>
          <p className="text-center text-xs text-muted-foreground">{company.legalName}</p>
        </div>
      </main>
    </div>
  )
}

// A scene from public/backgrounds, changing every 15 seconds, with the page's colours following it. The next picture is
// downloaded and decoded before it shows, so it never appears half drawn. `previous` stays under the new one while it
// fades in, so the change is a crossfade; the colours fade at the same pace (index.css, `[data-ui="login"]`).
function useRotatingScene(): { scene: Scene; previous?: Scene } {
  const [{ index, previousIndex }, setIndexes] = useState(() => ({
    index: Math.floor(Math.random() * scenes.length),
    previousIndex: undefined as number | undefined,
  }))
  const scene = scenes[index]
  // Before paint, so the first frame already has the scene's colours.
  useLayoutEffect(() => applyScene(scene), [scene])
  useLayoutEffect(() => clearScene, [])
  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      const next = (index + 1) % scenes.length
      const picture = new Image()
      picture.src = sceneImage(scenes[next])
      picture
        .decode()
        .catch(() => undefined)
        .then(() => !cancelled && setIndexes({ index: next, previousIndex: index }))
    }, SCENE_SECONDS * 1000)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [index])

  return { scene, previous: previousIndex === undefined ? undefined : scenes[previousIndex] }
}
