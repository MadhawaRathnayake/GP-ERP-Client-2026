import { test, expect } from "@playwright/test"

import { createQuotationAsSales } from "../helpers.ts"

// Saves one quotation, then reads.
test.describe("Sales person: searches quotations", () => {
  // The list opens on the user's own branch: make sure it holds one.
  test.beforeAll(async ({ browser }) => {
    await createQuotationAsSales(browser)
  })

  test("finds a quotation by its number in the search box", async ({ page }) => {
    await page.goto("/quotations")
    const number = await page.getByRole("row").nth(1).getByRole("link").first().innerText()

    await page.getByPlaceholder(/Search number/).fill(number)
    await expect(page).toHaveURL(/q=/)
    await expect(page.getByRole("row").nth(1)).toContainText(number)
  })

  test("a search with no match shows no rows", async ({ page }) => {
    await page.goto("/quotations")
    await page.getByPlaceholder(/Search number/).fill("zzzz-no-such-quotation")
    await expect(page.getByText(/match "zzzz-no-such-quotation"/)).toBeVisible()
  })

  test("searches every quotation on the server with Advanced search", async ({ page }) => {
    await page.goto("/quotations")
    const number = await page.getByRole("row").nth(1).getByRole("link").first().innerText()

    await page.getByPlaceholder(/Search number/).fill(number)
    await page.getByRole("button", { name: "Advanced search", exact: true }).click()
    await expect(page.getByRole("button", { name: "Advanced search", exact: true })).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("row").nth(1)).toContainText(number)
  })
})
