import { test, expect, type Browser, type Page } from "@playwright/test"

import { confirmAction } from "../quotations/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import { ORDER_SKU, asDirector, createRequisition, giveReason, orderOf, procurementState, requisitionOf } from "./helpers.ts"

test.use({ storageState: procurementState })

// A local IR the Director has approved. The Director has no "Approve & create purchase order" on screen (it needs
// PURCHASE_ORDERS.CREATE too, which the role doesn't have), so the approval is made through the API.
async function approvedRequisition(page: Page, browser: Browser, quantity = 6) {
  const id = await createRequisition(page, { quantity })
  await asDirector(browser, async (director) => {
    const res = await api(director).post(`/internal-requisitions/${id}/approve`, {})
    expect(res.ok(), await res.text()).toBe(true)
  })
  return id
}

// The member's "Create purchase order" on an approved IR: a unit price for its line. Returns the PO's id.
async function createOrder(page: Page, requisitionId: number, unitPrice: string) {
  await page.goto(`/internal-requisitions/${requisitionId}`)
  await page.getByRole("link", { name: "Create purchase order", exact: true }).click()
  await page.getByRole("textbox", { name: "Unit price" }).fill(unitPrice)
  await page.getByPlaceholder("e.g. Deliver before 10 a.m.").fill("Deliver to the Main warehouse before 10 a.m.")
  await page.getByRole("button", { name: "Create purchase order", exact: true }).last().click()
  await expect(page).toHaveURL(/\/purchase-orders\/\d+$/)
  return Number(page.url().split("/").pop())
}

// SP-21 … SP-25, SP-27, SP-28, SP-X2, SP-X4 (approve and reject; e2e/accounts.ts gives the team PURCHASE_ORDERS.CANCEL), SP-R2 … SP-R6, SP-R9.
test.describe("Procurement Team: purchase orders", () => {
  test("a pending local IR can't be ordered by the member", async ({ page }) => {
    const id = await createRequisition(page)
    await expect(page.getByRole("link", { name: "Approve & create purchase order" })).toHaveCount(0)
    await page.goto(`/purchase-orders/create?internalRequisitionId=${id}`)
    await expect(page.getByText(/waiting for approval/)).toBeVisible()
    const { supplierId, items } = await requisitionOf(page, id)
    const res = await api(page).post("/purchase-orders", {
      internalRequisitionId: id,
      supplierId,
      items: [{ productId: items[0]!.productId, quantity: 1, unitPrice: 100000 }],
    })
    expect(res.status()).toBe(403)
    expect((await requisitionOf(page, id)).status).toBe("pending")
  })

  test("orders an approved IR; the Director approves; the PDF appears", async ({ page, browser }) => {
    const requisitionId = await approvedRequisition(page, browser, 6)
    const orderId = await createOrder(page, requisitionId, "228000")
    const order = await orderOf(page, orderId)
    expect(order.status).toBe("pending")
    expect(order.internalRequisitionId).toBe(requisitionId)
    expect(Number(order.items[0]!.unitPrice)).toBe(228000)
    // The page shows the server's total.
    expect(Number(order.grandTotal)).toBeGreaterThan(6 * 228000 - 1)
    expect((await requisitionOf(page, requisitionId)).purchaseOrder?.id).toBe(orderId)

    // Not approved yet: no PDF to send, and the member can't approve or reject.
    await expect(page.getByRole("button", { name: "Preview PDF" })).toHaveCount(0)
    for (const label of ["Approve", "Reject"]) {
      await expect(page.getByRole("button", { name: label, exact: true })).toHaveCount(0)
    }
    expect((await api(page).post(`/purchase-orders/${orderId}/approve`, {})).status()).toBe(403)
    expect((await api(page).post(`/purchase-orders/${orderId}/reject`, { reason: "Test" })).status()).toBe(403)

    await asDirector(browser, async (director) => {
      await director.goto(`/purchase-orders/${orderId}`)
      await confirmAction(director, "Approve")
    })
    expect((await orderOf(page, orderId)).status).toBe("approved")
    await page.reload()
    await expect(page.getByRole("button", { name: "Preview PDF" })).toBeVisible()

    // Approved: no more edits, and no second PO for the same IR.
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0)
    const edit = await api(page).patch(`/purchase-orders/${orderId}`, { remarks: "Changed" })
    expect(edit.status()).toBe(409)
    expect(await edit.text()).toContain("PURCHASE_ORDER_NOT_EDITABLE")
    const { supplierId } = await requisitionOf(page, requisitionId)
    const second = await api(page).post("/purchase-orders", {
      internalRequisitionId: requisitionId,
      supplierId,
      items: [{ productId: order.items[0]!.productId, quantity: 1, unitPrice: 1000 }],
    })
    expect(second.status()).toBe(409)
  })

  test("the Director rejects a PO; the member corrects the price and resubmits", async ({ page, browser }) => {
    const requisitionId = await approvedRequisition(page, browser, 4)
    const orderId = await createOrder(page, requisitionId, "250000")
    const reason = "The agreed price is 228,000"
    await asDirector(browser, async (director) => {
      await director.goto(`/purchase-orders/${orderId}`)
      await giveReason(director, "Reject", reason)
    })
    expect((await orderOf(page, orderId)).status).toBe("rejected")

    await page.reload()
    await expect(page.getByText(reason)).toBeVisible()
    await page.getByRole("link", { name: "Edit & resubmit", exact: true }).click()
    await page.getByRole("textbox", { name: "Unit price" }).fill("228000")
    await page.getByRole("button", { name: "Save & resubmit", exact: true }).first().click()
    await expect(page).toHaveURL(new RegExp(`/purchase-orders/${orderId}$`))
    const resubmitted = await orderOf(page, orderId)
    expect(resubmitted.status).toBe("pending")
    expect(Number(resubmitted.items[0]!.unitPrice)).toBe(228000)
  })

  test("a line removed from the PO can be added back; no negative price", async ({ page, browser }) => {
    const requisitionId = await approvedRequisition(page, browser, 3)
    await page.goto(`/purchase-orders/create?internalRequisitionId=${requisitionId}`)
    await page.getByRole("button", { name: `Remove ${ORDER_SKU}` }).click()
    await expect(page.getByRole("textbox", { name: "Unit price" })).toHaveCount(0)
    await page.getByRole("button", { name: ORDER_SKU, exact: true }).click()
    await expect(page.getByRole("textbox", { name: "Unit price" })).toHaveCount(1)

    const { supplierId, items } = await requisitionOf(page, requisitionId)
    const negative = await api(page).post("/purchase-orders", {
      internalRequisitionId: requisitionId,
      supplierId,
      items: [{ productId: items[0]!.productId, quantity: 1, unitPrice: -5 }],
    })
    expect(negative.status()).toBe(400)
    expect((await requisitionOf(page, requisitionId)).purchaseOrder).toBeNull()
  })

  // SP-R6: the server saves a PO line for more than the IR asked (4 on an IR for 3). Skipped until the owner decides
  // whether a PO may order more than its requisition.
  test.fixme("refuses a PO line for more than the IR asked", async ({ page, browser }) => {
    const requisitionId = await approvedRequisition(page, browser, 3)
    const { supplierId, items } = await requisitionOf(page, requisitionId)
    const tooMany = await api(page).post("/purchase-orders", {
      internalRequisitionId: requisitionId,
      supplierId,
      items: [{ productId: items[0]!.productId, quantity: 4, unitPrice: 228000 }],
    })
    expect(tooMany.status()).toBe(409)
  })

  test("an international IR has no purchase order", async ({ page, browser }) => {
    const id = await createRequisition(page, { international: true })
    await asDirector(browser, async (director) => {
      expect((await api(director).post(`/internal-requisitions/${id}/approve`, {})).ok()).toBe(true)
    })
    await page.goto(`/purchase-orders/create?internalRequisitionId=${id}`)
    await expect(page.getByText(/is international, so it has no purchase order/)).toBeVisible()
    const requisition = await requisitionOf(page, id)
    const { supplierId } = await requisitionOf(page, id)
    const res = await api(page).post("/purchase-orders", {
      internalRequisitionId: id,
      supplierId,
      items: [{ productId: requisition.items[0]!.productId, quantity: 1, unitPrice: 1000 }],
    })
    expect(res.status()).toBe(409)
  })

  test("cancelling a PO cancels its IR", async ({ page, browser }) => {
    const requisitionId = await approvedRequisition(page, browser, 2)
    const orderId = await createOrder(page, requisitionId, "228000")
    await giveReason(page, "Cancel PO", "The supplier can't deliver this month")
    expect((await orderOf(page, orderId)).status).toMatch(/^cancelled/)
    expect((await requisitionOf(page, requisitionId)).status).toMatch(/^cancelled/)
  })
})
