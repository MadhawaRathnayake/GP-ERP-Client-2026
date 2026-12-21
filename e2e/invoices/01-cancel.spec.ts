import { test, expect, request, type Browser, type Page } from "@playwright/test"

import { accountOf, stateOf } from "../accounts.ts"
import { giveReason } from "../procurement/helpers.ts"
import { confirmAction } from "../quotations/helpers.ts"
import { createDraftInvoice } from "./helpers.ts"

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3001/api/v1"

// Cancelling needs a reason. With invoice cancellations needing approval (accounts.setup.ts turns every approval on),
// the Sales Team only asks; the Director decides a draft's, and only a System Administrator a finalized one's
// (INVOICES.CANCEL_FINALIZED). Signed in as a Sales Team member unless a test says otherwise.

// The warehouse adds the item preparer and finalizes it (INVOICES.FINALIZE), as they do once the goods are ready.
async function finalizeAsWarehouse(id: number) {
  const warehouse = await request.newContext({ storageState: stateOf("warehouseMember") })
  const preparers = (await (await warehouse.get(`${apiUrl}/invoices/item-preparers`)).json()) as { id: string; name: string }[]
  const preparer = preparers.find((one) => one.name === accountOf("warehouseMember").people[0]!.name)!
  const set = await warehouse.post(`${apiUrl}/invoices/${id}/item-preparer`, { data: { userId: preparer.id } })
  expect(set.ok(), await set.text()).toBe(true)
  const res = await warehouse.post(`${apiUrl}/invoices/${id}/finalize`)
  expect(res.ok(), await res.text()).toBe(true)
  await warehouse.dispose()
}

async function openAs(browser: Browser, key: "director" | "systemAdmin", id: number) {
  const context = await browser.newContext({ storageState: stateOf(key) })
  const page = await context.newPage()
  await page.goto(`/invoices/${id}`)
  return page
}

const history = (page: Page) => page.getByRole("heading", { name: "Approval history" }).locator("..")

test.describe("Invoices: cancelling", () => {
  test("a Sales Team member asks to cancel a draft and withdraws; the history keeps both", async ({ page }) => {
    await createDraftInvoice(page)
    await giveReason(page, "Cancel invoice", "Customer will pay next month")
    await expect(page.getByText("Waiting for approval to cancel")).toBeVisible()
    await expect(page.getByRole("button", { name: "Cancel invoice" })).toHaveCount(0)

    await confirmAction(page, "Withdraw request")
    await expect(page.getByText("Waiting for approval to cancel")).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Cancel invoice" })).toBeVisible()
    await expect(history(page).getByText("Requested")).toBeVisible()
    await expect(history(page).getByText("Customer will pay next month")).toBeVisible()
    await expect(history(page).getByText("Withdrawn")).toBeVisible()
  })

  test("the Director approves a request: the draft is cancelled with its reason", async ({ page, browser }) => {
    const id = await createDraftInvoice(page)
    await giveReason(page, "Cancel invoice", "Wrong customer picked")

    const director = await openAs(browser, "director", id)
    await confirmAction(director, "Approve cancel")
    await expect(director.getByRole("button", { name: "Approve cancel" })).toHaveCount(0)
    await expect(director.getByText("Cancel reason")).toBeVisible()
    await expect(history(director).getByText("Approved", { exact: true })).toBeVisible()
    await director.context().close()

    const res = await page.request.get(`${apiUrl}/invoices/${id}`)
    expect(await res.json()).toMatchObject({ status: "cancelled", cancelReason: "Wrong customer picked" })
  })

  test("the Director refuses a request: the invoice stays, and both reasons are kept", async ({ page, browser }) => {
    const id = await createDraftInvoice(page)
    await giveReason(page, "Cancel invoice", "Duplicate of another invoice")

    const director = await openAs(browser, "director", id)
    await giveReason(director, "Don't cancel", "It is not a duplicate")
    await expect(director.getByText("Waiting for approval to cancel")).toHaveCount(0)
    await expect(history(director).getByText("Duplicate of another invoice")).toBeVisible()
    await expect(history(director).getByText("Rejected")).toBeVisible()
    await expect(history(director).getByText("It is not a duplicate")).toBeVisible()
    await director.context().close()

    const res = await page.request.get(`${apiUrl}/invoices/${id}`)
    expect(await res.json()).toMatchObject({ status: "draft", cancelRequestedAt: null })
  })

  test("only a System Administrator approves cancelling a finalized invoice", async ({ page, browser }) => {
    const id = await createDraftInvoice(page)
    await finalizeAsWarehouse(id)
    await page.reload()
    // Asking doesn't need CANCEL_FINALIZED.
    await giveReason(page, "Cancel invoice", "Price was wrong")

    const director = await openAs(browser, "director", id)
    await expect(director.getByRole("button", { name: "Don't cancel" })).toBeVisible()
    await expect(director.getByRole("button", { name: "Approve cancel" })).toHaveCount(0)
    await director.context().close()

    const admin = await openAs(browser, "systemAdmin", id)
    await confirmAction(admin, "Approve cancel")
    await expect(admin.getByText("Cancel reason")).toBeVisible()
    await admin.context().close()

    const res = await page.request.get(`${apiUrl}/invoices/${id}`)
    expect(await res.json()).toMatchObject({ status: "cancelledAfterFinalized", cancelReason: "Price was wrong" })
  })

  test("with approval off, a draft is cancelled at once, a finalized one only by who may", async ({ page }) => {
    const superAdmin = await request.newContext({ storageState: stateOf("superAdmin") })
    const rule = async (isRequired?: boolean) => {
      if (isRequired !== undefined) {
        const res = await superAdmin.patch(`${apiUrl}/approvals/rules/INVOICE_CANCELLATIONS`, { data: { isRequired } })
        expect(res.ok(), await res.text()).toBe(true)
      }
      const rules = (await (await superAdmin.get(`${apiUrl}/approvals/rules`)).json()) as { screen: string; isRequired: boolean }[]
      return rules.find((one) => one.screen === "INVOICE_CANCELLATIONS")!.isRequired
    }
    const before = await rule()
    try {
      await rule(false)
      const draft = await createDraftInvoice(page)
      await giveReason(page, "Cancel invoice", "Customer changed their mind")
      await expect(page.getByText("Waiting for approval to cancel")).toHaveCount(0)
      expect(await (await page.request.get(`${apiUrl}/invoices/${draft}`)).json()).toMatchObject({ status: "cancelled" })

      const finalized = await createDraftInvoice(page)
      await finalizeAsWarehouse(finalized)
      const res = await page.request.post(`${apiUrl}/invoices/${finalized}/cancel`, { data: { reason: "Too late" } })
      expect(res.status()).toBe(403)
      expect(await res.text()).toContain("INVOICES.CANCEL_FINALIZED")
    } finally {
      await rule(before)
      await superAdmin.dispose()
    }
  })
})
