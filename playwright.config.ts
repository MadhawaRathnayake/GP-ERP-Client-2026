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
  // The whole app is tested as one chain on a new database (npm run db:install, db:seed): each step runs only after
  // the one before it passed, and uses what it made. A step's specs sign in as the test user whose job it is
  // (e2e/accounts.ts); add the next document's step at the end, depending on the step it needs.
  projects: [
    { name: "1 super admin sign-in", testMatch: /auth\.setup\.ts/ },
    {
      name: "2 super admin",
      testMatch: /super-admin\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["1 super admin sign-in"],
    },
    { name: "3 test accounts", testMatch: /accounts\.setup\.ts/, dependencies: ["2 super admin"] },
    { name: "4 master data", testMatch: /master-data\.setup\.ts/, dependencies: ["3 test accounts"] },
    {
      name: "5 quotations",
      testMatch: /quotations\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/salesAdmin.json" },
      dependencies: ["4 master data"],
    },
  ],
})
