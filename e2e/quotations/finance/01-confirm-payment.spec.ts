import { test, expect } from "@playwright/test"

import { confirmAction, createQuotationAsSales } from "../helpers.ts"

// A sales person saves a quotation; Finance confirms the customer's payment.
test.describe("Finance: confirms a customer's payment", () => {
  test("confirm payment locks editing", async ({ page, browser }) => {
    await page.goto(await createQuotationAsSales(browser))
    await confirmAction(page, "Confirm payment")

    await expect(page.getByRole("button", { name: "Undo confirmation" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0)
    // Finance doesn't make invoices, the Sales team does.
    await expect(page.getByRole("link", { name: "Create invoice" })).toHaveCount(0)
  })

  test("Finance can't confirm credit: that's the Sales team's call", async ({ page, browser }) => {
    await page.goto(await createQuotationAsSales(browser))
    await expect(page.getByRole("button", { name: "Confirm payment" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Confirm credit" })).toHaveCount(0)
  })
})
