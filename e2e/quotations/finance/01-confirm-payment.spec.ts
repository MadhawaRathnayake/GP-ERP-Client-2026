import { test, expect } from "@playwright/test"

import { confirmAction, createQuotation } from "../helpers.ts"

// Saves a new quotation and confirms it.
test.describe("Finance: confirms a customer's payment", () => {
  test("confirm payment locks editing and offers Create invoice", async ({ page }) => {
    await createQuotation(page)
    await confirmAction(page, "Confirm payment")

    await expect(page.getByRole("button", { name: "Undo confirmation" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Create invoice" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0)
  })

  test("Create invoice opens the invoice form for this quotation (not saved)", async ({ page }) => {
    await createQuotation(page)
    await confirmAction(page, "Confirm payment")
    await page.getByRole("link", { name: "Create invoice" }).click()
    await expect(page).toHaveURL(/\/invoices\/create\?quotationId=\d+/)
  })
})
