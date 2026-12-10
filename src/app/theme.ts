import { useSyncExternalStore } from "react"

export type Mode = "light" | "dark" | "system"

// `swatch` is the class for the theme's primary colour, shown in the picker.
export const themes = [
  { id: "classic", label: "Classic", swatch: "bg-[oklch(0.53_0.19_262)]" },
  { id: "ocean", label: "Ocean", swatch: "bg-[oklch(0.55_0.15_225)]" },
  { id: "forest", label: "Forest", swatch: "bg-[oklch(0.52_0.13_158)]" },
  { id: "solar", label: "Solar", swatch: "bg-[oklch(0.62_0.17_48)]" },
  { id: "aurora", label: "Aurora", swatch: "bg-[oklch(0.54_0.2_295)]" },
  { id: "paper", label: "Paper", swatch: "bg-[oklch(0.36_0.04_60)]" },
  { id: "midnight", label: "Midnight", swatch: "bg-[oklch(0.22_0.04_265)]" },
] as const

export type ThemeId = (typeof themes)[number]["id"]

// Scenes: the pictures in public/backgrounds, each with a palette taken from its colours (OKLCH hue and strength, the
// same inputs a colour theme sets). `blur` is a 24 px wide copy in backgrounds/blur: stretched over the page it looks
// blurred without a blur filter, which would cost every frame.
export const scenes = [
  { name: "Rainforest falls", file: "1.webp", tint: { h: 183, c: 0.018 }, brand: { h: 182, c: 0.105 } },
  { name: "Red canyon", file: "2.webp", tint: { h: 20, c: 0.027 }, brand: { h: 23, c: 0.154 } },
  { name: "Misty lake", file: "3.webp", tint: { h: 244, c: 0.008 }, brand: { h: 247, c: 0.085 } },
  { name: "Volcano dusk", file: "4.webp", tint: { h: 306, c: 0.012 }, brand: { h: 298, c: 0.12 } },
  { name: "Autumn valley", file: "5.webp", tint: { h: 69, c: 0.029 }, brand: { h: 59, c: 0.134 } },
  { name: "Lavender fields", file: "6.webp", tint: { h: 310, c: 0.028 }, brand: { h: 306, c: 0.168 } },
  { name: "Green meadow", file: "7.webp", tint: { h: 124, c: 0.029 }, brand: { h: 131, c: 0.136 } },
  { name: "Northern lights", file: "8.webp", tint: { h: 206, c: 0.014 }, brand: { h: 195, c: 0.089 } },
  { name: "Night arch", file: "9.webp", tint: { h: 268, c: 0.019 }, brand: { h: 267, c: 0.119 } },
  { name: "Snow peaks", file: "10.webp", tint: { h: 245, c: 0.008 }, brand: { h: 244, c: 0.093 } },
  { name: "Sakura", file: "11.webp", tint: { h: 6, c: 0.016 }, brand: { h: 14, c: 0.153 } },
  { name: "Desert dunes", file: "12.webp", tint: { h: 42, c: 0.028 }, brand: { h: 39, c: 0.143 } },
  { name: "Tea terraces", file: "13.webp", tint: { h: 132, c: 0.025 }, brand: { h: 136, c: 0.133 } },
  { name: "Palm sunset", file: "14.webp", tint: { h: 37, c: 0.03 }, brand: { h: 35, c: 0.17 } },
  { name: "Bamboo path", file: "15.webp", tint: { h: 141, c: 0.01 }, brand: { h: 141, c: 0.08 } },
  { name: "Glacier bay", file: "16.webp", tint: { h: 208, c: 0.015 }, brand: { h: 210, c: 0.099 } },
] as const

export type Scene = (typeof scenes)[number]

export const sceneImage = (scene: Scene) => `/backgrounds/${scene.file}`
export const sceneBlur = (scene: Scene) => `/backgrounds/blur/${scene.file}`

// The palette inputs (see index.css) a scene sets on <html>, over the user's colour theme, until `clearScene`.
const scenePaletteKeys = ["--tint-h", "--tint-c", "--brand-h", "--brand-c", "--brand-l"]

export function applyScene(scene: Scene) {
  const style = document.documentElement.style
  style.setProperty("--tint-h", String(scene.tint.h))
  style.setProperty("--tint-c", String(scene.tint.c))
  style.setProperty("--brand-h", String(scene.brand.h))
  style.setProperty("--brand-c", String(scene.brand.c))
  // Dark enough for white text on the buttons in every scene.
  style.setProperty("--brand-l", "0.5")
}

export function clearScene() {
  scenePaletteKeys.forEach((key) => document.documentElement.style.removeProperty(key))
}

// The keys and the way they're applied are repeated in index.html's inline script, which runs before the first paint.
const MODE_KEY = "ui-mode"
const THEME_KEY = "ui-theme"
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)")

// Storage can be unavailable (private mode, blocked site data); the choice then lasts until the page reloads.
function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not remembered; nothing else to do.
  }
}

const storedMode = read(MODE_KEY)
const storedTheme = read(THEME_KEY)
let state: { mode: Mode; theme: ThemeId } = {
  mode: storedMode === "light" || storedMode === "dark" ? storedMode : "system",
  theme: themes.find((theme) => theme.id === storedTheme)?.id ?? "classic",
}
const listeners = new Set<() => void>()

function apply() {
  const root = document.documentElement
  root.classList.toggle("dark", state.mode === "dark" || (state.mode === "system" && darkQuery.matches))
  if (state.theme === "classic") delete root.dataset.theme
  else root.dataset.theme = state.theme
}

function update(next: Partial<typeof state>) {
  state = { ...state, ...next }
  apply()
  listeners.forEach((listener) => listener())
}

apply()
darkQuery.addEventListener("change", () => state.mode === "system" && apply())

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Light / dark / system and the colour theme, for the profile menu and the toasts.
export function useAppearance() {
  const { mode, theme } = useSyncExternalStore(subscribe, () => state)
  return {
    mode,
    theme,
    setMode: (next: Mode) => {
      write(MODE_KEY, next)
      update({ mode: next })
    },
    setTheme: (next: ThemeId) => {
      write(THEME_KEY, next)
      update({ theme: next })
    },
  }
}
