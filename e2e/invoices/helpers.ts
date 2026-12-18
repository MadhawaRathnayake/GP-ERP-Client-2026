import { expect, type Browser, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { confirmAction } from "../quotations/helpers.ts"

// TEST_PRODUCTS of e2e/master-data.setup.ts (a test file can't import a setup file).
export const STOCKED_SKU = "INVSOLDY05K1PXX"
export const SERIAL_SKU = "INVSOLDY10K3PXX"

// A quotation for one unit of the product, credit confirmed, then its draft invoice, as a Sales Team member does it.
// Leaves the page on the invoice and returns its id. The product must have stock available (no Pre-order).
export async function createDraftInvoice(page: Page, sku = STOCKED_SKU) {
  await page.goto("/quotations/create")
  await page.getByRole("button", { name: "Customer", exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Select", exact: true }).first().click()
  // A Sales Team member is a sales manager, so the form has already picked them.
  await page.getByRole("button", { name: "Add products" }).first().click()
  await page.getByRole("dialog").getByPlaceholder("Search products…").fill(sku)
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Create", exact: true }).first().click()
  await expect(page).toHaveURL(/\/quotations\/\d+$/)

  await confirmAction(page, "Confirm credit")
  await page.getByRole("link", { name: "Create invoice" }).click()
  await expect(page).toHaveURL(/\/invoices\/create\?quotationId=\d+/)
  await page.getByRole("combobox").filter({ hasText: "Choose" }).click()
  await page.getByRole("option", { name: "Cash" }).click()
  const delivery = page.getByLabel("Date of Delivery")
  if (!(await delivery.inputValue())) await delivery.fill(new Date().toISOString().slice(0, 10))
  await page.getByRole("button", { name: "Save as draft" }).first().click()
  await expect(page).toHaveURL(/\/invoices\/\d+$/)
  return Number(page.url().split("/").pop())
}

// The same, in a Sales Team member's own session, for a test signed in as someone who can't make invoices.
export async function createDraftInvoiceAsSales(browser: Browser, sku = STOCKED_SKU) {
  const sales = await browser.newContext({ storageState: stateOf("salesMember") })
  const id = await createDraftInvoice(await sales.newPage(), sku)
  await sales.close()
  return id
}
