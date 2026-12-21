import { test, expect } from "@playwright/test"

import { giveReason } from "../../procurement/helpers.ts"
import { confirmAction, createQuotation } from "../helpers.ts"

// Saves a new quotation, cancels it and reopens it.
test.describe("Sales manager: cancels a quotation and reopens it", () => {
  test("an active quotation", async ({ page }) => {
    await createQuotation(page)
    await giveReason(page, "Cancel quotation", "The customer bought elsewhere")
    await expect(page.getByText("The customer bought elsewhere")).toBeVisible()

    await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible()
    await expect(page.getByRole("button", { name: /^Preview/ })).toHaveCount(0)

    await confirmAction(page, "Reopen")
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
  })

  test("a credit-confirmed quotation", async ({ page }) => {
    await createQuotation(page)
    await confirmAction(page, "Confirm credit")
    await giveReason(page, "Cancel quotation", "The customer asked for a new price")

    await confirmAction(page, "Reopen")
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
  })
})
