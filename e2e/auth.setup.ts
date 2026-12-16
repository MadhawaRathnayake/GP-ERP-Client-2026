import { test as setup, expect } from "@playwright/test"

import { stateOf } from "./accounts.ts"

// Step 1 of the chain: the only user a new database has (npm run db:seed) signs in through the login page. Every other
// test user is made from here, in e2e/accounts.setup.ts.
setup("sign in as the Super Admin", async ({ page }) => {
  const email = process.env.E2E_SUPER_ADMIN_EMAIL
  const password = process.env.E2E_SUPER_ADMIN_PASSWORD
  if (!email || !password) throw new Error("Set E2E_SUPER_ADMIN_EMAIL and E2E_SUPER_ADMIN_PASSWORD in .env")

  await page.goto("/login")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).not.toHaveURL(/\/login/)
  await page.context().storageState({ path: stateOf("superAdmin") })
})
