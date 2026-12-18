import { test, expect } from "@playwright/test"

import { addMore } from "../helpers.ts"

// Saves nothing: the form refuses before sending.
test.describe("Sales person: tries to create an incomplete quotation", () => {
  test("a form with only the sales manager says what is missing", async ({ page }) => {
    await page.goto("/quotations/create")
    await page.getByRole("button", { name: "Create", exact: true }).first().click()

    await expect(page.locator("[data-slot=form-message]", { hasText: "Choose a customer" })).toBeVisible()
    await expect(page.getByText("Add at least one product")).toBeVisible()
    await expect(page).toHaveURL(/\/quotations\/create$/)
  })

  test("Valid until added without a date asks for the date", async ({ page }) => {
    await page.goto("/quotations/create")
    await addMore(page, "Valid until")
    await page.getByRole("button", { name: "Create", exact: true }).first().click()
    await expect(page.getByText("Choose the date")).toBeVisible()
  })

  test("a product line can be added and removed again", async ({ page }) => {
    await page.goto("/quotations/create")
    await page.getByRole("button", { name: "Add products" }).first().click()
    await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click()
    await page.keyboard.press("Escape")
    await expect(page.getByText("Products, done")).toBeAttached()

    await page.getByRole("button", { name: /^Remove / }).first().click()
    await expect(page.getByText("Products, to do")).toBeAttached()
  })
})
