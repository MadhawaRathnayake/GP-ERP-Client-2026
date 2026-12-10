import { test as setup, expect } from "@playwright/test"

setup("sign in", async ({ page }) => {
  const email = process.env.E2E_EMAIL
  const password = process.env.E2E_PASSWORD
  if (!email || !password) throw new Error("Set E2E_EMAIL and E2E_PASSWORD in .env")

  await page.goto("/login")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).not.toHaveURL(/\/login/)
  await page.context().storageState({ path: "e2e/.auth/user.json" })
})
