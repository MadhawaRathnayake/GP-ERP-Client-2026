import { test, expect, request } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { confirmAction } from "../quotations/helpers.ts"
import { createDraftInvoice } from "./helpers.ts"

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3001/api/v1"

// Who may cancel an invoice: the Sales team a draft, only a System Administrator a finalized one
// (INVOICES.CANCEL_FINALIZED). Signed in as a Sales Team member unless a test says otherwise.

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
