import { test, expect, request, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { confirmAction } from "../quotations/helpers.ts"

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3001/api/v1"
// TEST_PRODUCTS.stocked of e2e/master-data.setup.ts (a test file can't import a setup file).
const STOCKED_SKU = "INVSOLDY05K1PXX"

// Who may cancel an invoice: the Sales team a draft, only a System Administrator a finalized one
// (INVOICES.CANCEL_FINALIZED). Signed in as a Sales Team member unless a test says otherwise.

// A quotation for the stocked product (no serial numbers to scan), credit confirmed, then its draft invoice. Leaves
// the page on the invoice and returns its id.
async function createDraftInvoice(page: Page) {
  await page.goto("/quotations/create")
  await page.getByRole("button", { name: "Customer", exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Select", exact: true }).first().click()
  // A Sales Team member is a sales manager, so the form has already picked them.
  await page.getByRole("button", { name: "Add products" }).first().click()
  await page.getByRole("dialog").getByPlaceholder("Search products…").fill(STOCKED_SKU)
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

// The warehouse finalizes it (INVOICES.FINALIZE), as they do once the goods are ready.
async function finalizeAsWarehouse(id: number) {
  const warehouse = await request.newContext({ storageState: stateOf("warehouseMember") })
  const res = await warehouse.post(`${apiUrl}/invoices/${id}/finalize`)
  expect(res.ok(), await res.text()).toBe(true)
  await warehouse.dispose()
}

test.describe("Invoices: who may cancel", () => {
  test("a Sales Team member cancels a draft invoice", async ({ page }) => {
    await createDraftInvoice(page)
    await confirmAction(page, "Cancel invoice")
    await expect(page.getByRole("button", { name: "Cancel invoice" })).toHaveCount(0)
  })

  test("a Sales Team member can't cancel a finalized invoice", async ({ page }) => {
    const id = await createDraftInvoice(page)
    await finalizeAsWarehouse(id)
    await page.reload()
    await expect(page.getByRole("button", { name: "Cancel invoice" })).toHaveCount(0)

    const res = await page.request.post(`${apiUrl}/invoices/${id}/cancel`)
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("INVOICES.CANCEL_FINALIZED")
  })

  test("a System Administrator cancels a finalized invoice", async ({ page, browser }) => {
    const id = await createDraftInvoice(page)
    await finalizeAsWarehouse(id)

    const admin = await browser.newContext({ storageState: stateOf("systemAdmin") })
    const adminPage = await admin.newPage()
    await adminPage.goto(`/invoices/${id}`)
    await confirmAction(adminPage, "Cancel invoice")
    await expect(adminPage.getByRole("button", { name: "Cancel invoice" })).toHaveCount(0)
    await admin.close()
  })
})
