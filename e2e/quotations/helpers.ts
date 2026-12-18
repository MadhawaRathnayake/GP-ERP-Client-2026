import { expect, type Browser, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"

// The note every quotation a test saves carries.
export const TEST_NOTE = "Customer asked for installation within two weeks of payment"

// Fills the smallest valid quotation: the first customer, sales manager and product in the pickers.
export async function fillMinimalQuotation(page: Page) {
  await page.getByRole("button", { name: "Customer", exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Select", exact: true }).first().click()

  // The form picks the signed-in user when they are a sales manager; otherwise choose the first.
  const manager = page.getByRole("combobox").filter({ hasText: "Choose" })
  if (await manager.count()) {
    await manager.first().click()
    await page.getByRole("option").first().click()
  }

  await page.getByRole("button", { name: "Add products" }).first().click()
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click()
  await page.keyboard.press("Escape")

  // The first product may have no stock: the form then insists on Pre-order.
  await page.getByRole("checkbox", { name: "Pre-order" }).check()

  await addMore(page, "Notes")
  await page.getByRole("textbox", { name: "Notes" }).fill(TEST_NOTE)
}

// Shows an optional detail (Valid until, Delivery location, Terms, Notes) from "Add more".
export async function addMore(page: Page, label: string) {
  await page.getByRole("button", { name: label, exact: true }).click()
}

// Creates a quotation through the form and leaves the page on it. Returns its number.
export async function createQuotation(page: Page) {
  await page.goto("/quotations/create")
  await fillMinimalQuotation(page)
  await page.getByRole("button", { name: "Create", exact: true }).first().click()
  await expect(page).toHaveURL(/\/quotations\/\d+$/)
  const heading = page.getByRole("heading", { name: /^Quotation / })
  await expect(heading).toBeVisible()
  return (await heading.innerText()).replace(/^Quotation\s+/, "").split(" ")[0]
}

// Presses a top-bar action, then the same button in its "Are you sure?" dialog.
export async function confirmAction(page: Page, label: string) {
  await page.getByRole("button", { name: label, exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: label, exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
}

// Creates a quotation as a Sales Team member in a session of their own, for a test signed in as someone who can't
// (Finance). Returns its page's URL.
export async function createQuotationAsSales(browser: Browser) {
  const sales = await browser.newContext({ storageState: stateOf("salesMember") })
  const page = await sales.newPage()
  await createQuotation(page)
  const url = page.url()
  await sales.close()
  return url
}
