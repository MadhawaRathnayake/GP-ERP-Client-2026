import { defineConfig, devices } from "@playwright/test"

// E2E_EMAIL / E2E_PASSWORD come from .env (never committed). The app (npm run dev) and the server must be running.
try {
  process.loadEnvFile(".env")
} catch {
  // no .env: the variables may be set in the shell instead
}

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/results",
  reporter: [["html", { outputFolder: "e2e/report", open: "never" }]],
  // One at a time and slowed down, so you can watch what each test does. E2E_SLOWMO=0 runs at full speed.
  workers: 1,
  timeout: 120_000,
  use: {
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? 700) },
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chrome",
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/user.json" },
      dependencies: ["setup"],
    },
  ],
})
