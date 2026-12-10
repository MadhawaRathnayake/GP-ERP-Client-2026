import { test, expect } from "@playwright/test"

import { confirmAction, createQuotation } from "../helpers.ts"

// Saves a new quotation, confirms credit, then undoes it.
test.describe("Finance: allows credit, then undoes it", () => {
  test("confirm credit, then undo back to active", async ({ page }) => {
    await createQuotation(page)
    await confirmAction(page, "Confirm credit")
    await expect(page.getByRole("button", { name: "Undo confirmation" })).toBeVisible()

    await confirmAction(page, "Undo confirmation")
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Confirm credit" })).toBeVisible()
  })
})
