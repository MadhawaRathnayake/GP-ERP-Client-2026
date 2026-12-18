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
    // The company's real roles and people first, so the Super Admin tests work on them and never make roles of their own.
    { name: "2 test accounts", testMatch: /accounts\.setup\.ts/, dependencies: ["1 super admin sign-in"] },
    {
      name: "3 super admin",
      testMatch: /super-admin\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["2 test accounts"],
    },
    { name: "4 master data", testMatch: /master-data\.setup\.ts/, dependencies: ["3 super admin"] },
    // Each folder signs in as the team whose work it is (e2e/accounts.ts).
    {
      name: "5 quotations: sales",
      testMatch: /quotations\/sales-person\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/salesMember.json" },
      dependencies: ["4 master data"],
    },
    {
      name: "5 quotations: sales manager",
      testMatch: /quotations\/sales-manager\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/salesManager.json" },
      dependencies: ["4 master data"],
    },
    {
      name: "5 quotations: finance",
      testMatch: /quotations\/finance\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/financeMember.json" },
      dependencies: ["4 master data"],
    },
    {
      name: "6 system admin",
      testMatch: /system-admin\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/systemAdmin.json" },
      dependencies: ["3 super admin"],
    },
    {
      name: "7 invoices",
      testMatch: /invoices\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/salesMember.json" },
      dependencies: ["4 master data"],
    },
    // The warehouse picks up the Sales Team's draft invoices: scans, finalizes, issues; and moves stock between warehouses.
    {
      name: "8 warehouse",
      testMatch: /warehouse\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/warehouseMember.json" },
      dependencies: ["7 invoices"],
    },
    // The Procurement Team raises requisitions and orders; the Director approves or rejects them.
    {
      name: "9 procurement",
      testMatch: /procurement\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/procurementMember.json" },
      dependencies: ["4 master data"],
    },
    // The Warehouse Team receives what Procurement ordered.
    {
      name: "10 goods in",
      testMatch: /goods-in\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/warehouseMember.json" },
      dependencies: ["4 master data"],
    },
  ],
})
