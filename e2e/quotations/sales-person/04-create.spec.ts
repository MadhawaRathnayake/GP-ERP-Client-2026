import { test, expect } from "@playwright/test"

import { createQuotation, fillMinimalQuotation, TEST_NOTE } from "../helpers.ts"

// Saves new quotations.
test.describe("Sales person: creates a quotation", () => {
  test("with only the required fields", async ({ page }) => {
    const number = await createQuotation(page)
    await expect(page.getByText(`Created quotation ${number}`)).toBeVisible()
    await expect(page.getByText(TEST_NOTE)).toBeVisible()
  })

  test("with every option filled", async ({ page }) => {
    await page.goto("/quotations/create")
    await fillMinimalQuotation(page)

    await page.getByLabel("Payment terms").click()
    await page.getByRole("option", { name: "Advance Payment" }).click()
    await page.getByLabel("Expires").click()
    await page.locator('input[type="date"][aria-label="Valid until"]').fill("2027-12-31")
    await page.getByLabel("Pre-order products").click()
    await page.getByLabel("Delivery location").fill("No. 45, Temple Road, Kurunegala")
    await page.getByLabel("Terms").fill("50% advance, balance on delivery")

    await page.getByLabel("Quantity").first().fill("2")
    await page.getByLabel("Discount", { exact: true }).first().fill("10")
    await page.getByLabel("Discount type").first().click()
    await page.getByRole("option", { name: "%" }).click()

    await page.getByRole("button", { name: "Create", exact: true }).first().click()
    await expect(page).toHaveURL(/\/quotations\/\d+$/)

    await expect(page.getByText("(Pre-order)")).toBeVisible()
    await expect(page.getByText("Advance Payment")).toBeVisible()
    await expect(page.getByText("Valid Until")).toBeVisible()
    await expect(page.getByText("No. 45, Temple Road, Kurunegala")).toBeVisible()
    await expect(page.getByText("50% advance, balance on delivery")).toBeVisible()
    await expect(page.getByText("10%")).toBeVisible()
  })

  test("with a special price on a line", async ({ page }) => {
    await page.goto("/quotations/create")
    await fillMinimalQuotation(page)
    await page.getByLabel("Special price").first().fill("1234.50")
    await page.getByRole("button", { name: "Create", exact: true }).first().click()
    await expect(page).toHaveURL(/\/quotations\/\d+$/)
    await expect(page.getByText("1,234.50").first()).toBeVisible()
  })
})
