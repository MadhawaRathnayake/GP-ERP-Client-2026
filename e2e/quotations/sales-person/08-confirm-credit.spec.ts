import { test, expect } from "@playwright/test"

import { confirmAction, createQuotation } from "../helpers.ts"

// The Sales team gives a customer credit; payments are Finance's.
test.describe("Sales person: allows credit, then undoes it", () => {
  test("confirm credit offers Create invoice; undo goes back to active", async ({ page }) => {
    await createQuotation(page)
    await expect(page.getByRole("button", { name: "Confirm payment" })).toHaveCount(0)
    await confirmAction(page, "Confirm credit")
    await expect(page.getByRole("link", { name: "Create invoice" })).toBeVisible()

    await confirmAction(page, "Undo confirmation")
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Confirm credit" })).toBeVisible()
  })
})
