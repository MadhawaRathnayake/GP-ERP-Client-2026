import { test, expect } from "@playwright/test"

import { confirmAction, createQuotationAsSales } from "../helpers.ts"

// A payment confirmed by mistake is undone.
test.describe("Finance: undoes a payment confirmed by mistake", () => {
  test("confirm payment, then undo back to active", async ({ page, browser }) => {
    await page.goto(await createQuotationAsSales(browser))
    await confirmAction(page, "Confirm payment")
    await confirmAction(page, "Undo confirmation")
    await expect(page.getByRole("button", { name: "Confirm payment" })).toBeVisible()
  })
})
