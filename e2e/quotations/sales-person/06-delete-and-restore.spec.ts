import { test, expect } from "@playwright/test"

import { confirmAction, createQuotation } from "../helpers.ts"

// Deletes only the quotation this test created (the app's soft delete: hidden, kept, restorable), then restores it.
test.describe("Sales person: deletes a quotation by mistake and restores it", () => {
  test("delete hides it, restore brings it back", async ({ page }) => {
    await createQuotation(page)
    const url = page.url()

    await confirmAction(page, "Delete")
    await expect(page.getByText("Deleted the quotation")).toBeVisible()
    await expect(page).toHaveURL(/\/quotations$/)

    await page.goto(url)
    await page.getByRole("button", { name: "Restore" }).click()
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible()
  })
})
