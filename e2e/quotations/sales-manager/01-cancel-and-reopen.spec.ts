import { test, expect } from "@playwright/test"

import { confirmAction, createQuotation } from "../helpers.ts"

// Saves a new quotation, cancels it and reopens it.
test.describe("Sales manager: cancels a quotation and reopens it", () => {
  test("an active quotation", async ({ page }) => {
    await createQuotation(page)
    await confirmAction(page, "Cancel quotation")

    await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible()
    await expect(page.getByRole("button", { name: /^Preview/ })).toHaveCount(0)

    await confirmAction(page, "Reopen")
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
  })

  test("a payment-confirmed quotation", async ({ page }) => {
    await createQuotation(page)
    await confirmAction(page, "Confirm payment")
    await confirmAction(page, "Cancel quotation")

    await confirmAction(page, "Reopen")
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
  })
})
