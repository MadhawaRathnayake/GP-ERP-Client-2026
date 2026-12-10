import { test, expect } from "@playwright/test"

// Read only.
test.describe("Sales person: browses quotations", () => {
  test("opens the list and a quotation from it", async ({ page }) => {
    await page.goto("/quotations")
    await expect(page.getByRole("heading", { name: "Quotations" })).toBeVisible()

    const firstRow = page.getByRole("row").nth(1)
    await expect(firstRow).toBeVisible()
    await firstRow.click()
    await expect(page).toHaveURL(/\/quotations\/\d+$/)
    await expect(page.getByRole("heading", { name: /^Quotation / })).toBeVisible()
  })

  test("goes back to the list with the back button", async ({ page }) => {
    await page.goto("/quotations")
    await page.getByRole("row").nth(1).click()
    await page.getByRole("link", { name: "Quotations" }).first().click()
    await expect(page).toHaveURL(/\/quotations$/)
  })
})
