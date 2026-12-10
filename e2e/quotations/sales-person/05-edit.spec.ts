import { test, expect } from "@playwright/test"

import { createQuotation } from "../helpers.ts"

// Saves a new quotation, then changes it.
test.describe("Sales person: edits an active quotation", () => {
  test("changes the quantity and delivery location", async ({ page }) => {
    const number = await createQuotation(page)

    await page.getByRole("link", { name: "Edit" }).click()
    await expect(page).toHaveURL(/\/edit$/)
    await page.getByLabel("Quantity").first().fill("3")
    await page.getByLabel("Delivery location").fill("E2E edited site")
    await page.getByRole("button", { name: "Save", exact: true }).first().click()

    await expect(page.getByText(`Saved quotation ${number}`)).toBeVisible()
    await expect(page.getByText("E2E edited site")).toBeVisible()
  })
})
