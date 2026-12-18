import { test, expect } from "@playwright/test"

import { STOCKED_SKU } from "../invoices/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import { onHand, productBySku, warehouseNamed, warehouseState } from "../warehouse/helpers.ts"
import { asProcurement, noteOf, orderGoods, receiptOf, recordDelivery } from "./helpers.ts"

test.use({ storageState: warehouseState })

const invoiceNo = () => `INV-${String(Date.now()).slice(-6)}`

// WM-5, WM-6, WM-7, WM-R1; SP-29, SP-30, SP-36, SP-37, SP-38.
test.describe("Warehouse Team: recording deliveries", () => {
  test("a delivery in two parts: one GRN, stock in at once, outstanding drops", async ({ page, browser }) => {
    const order = await orderGoods(browser, STOCKED_SKU, 5)
    const main = await warehouseNamed(page, "Main")
    const before = await productBySku(page, STOCKED_SKU)

    const first = invoiceNo()
    const grnId = await recordDelivery(page, `/purchase-orders/${order.orderId}`, { quantity: 3, invoiceNo: first })
    let note = await noteOf(page, grnId)
    expect(note.internalRequisitionId).toBe(order.requisitionId)
    expect(note.status).toBe("partiallyCompleted")
    expect(note.items[0]).toMatchObject({ receivedQuantity: 3, outstandingQuantity: 2 })
    expect(note.deliveries[0]).toMatchObject({ supplierInvoiceNumber: first, warehouseId: main.id })
    await expect(page.getByText(note.grnNumber).first()).toBeVisible()

    const middle = await productBySku(page, STOCKED_SKU)
    expect(onHand(middle, main.id)).toBe(onHand(before, main.id) + 3)
    expect(middle.stockAvailable).toBe(before.stockAvailable + 3)

    // The order's page shows the receipt and links its GRN.
    await page.goto(`/purchase-orders/${order.orderId}`)
    await expect(page.getByRole("heading", { name: "Goods received" })).toBeVisible()
    await expect(page.getByText(note.grnNumber).first()).toBeVisible()

    // The second delivery joins the same GRN.
    const again = await recordDelivery(page, `/goods-received-notes/${grnId}`, { quantity: 2, invoiceNo: invoiceNo() })
    expect(again).toBe(grnId)
    note = await noteOf(page, grnId)
    expect(note.deliveries).toHaveLength(2)
    expect(note.items[0]).toMatchObject({ receivedQuantity: 5, outstandingQuantity: 0 })
    expect(note.status).not.toBe("partiallyCompleted")
    expect(onHand(await productBySku(page, STOCKED_SKU), main.id)).toBe(onHand(before, main.id) + 5)

    // Nothing outstanding: no more deliveries.
    const receipt = await receiptOf(page, order.requisitionId)
    expect(receipt.blockedReason).not.toBeNull()
    await page.goto(`/purchase-orders/${order.orderId}`)
    await expect(page.getByRole("heading", { name: "Goods received" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Record delivery", exact: true })).toHaveCount(0)
  })

  test("an approved international IR is received without a PO", async ({ page, browser }) => {
    const order = await orderGoods(browser, STOCKED_SKU, 2, "international")
    const grnId = await recordDelivery(page, `/internal-requisitions/${order.requisitionId}`, { quantity: 2, invoiceNo: invoiceNo() })
    const note = await noteOf(page, grnId)
    expect(note.internalRequisitionId).toBe(order.requisitionId)
    expect(note.items[0]).toMatchObject({ receivedQuantity: 2, outstandingQuantity: 0 })
    expect((await receiptOf(page, order.requisitionId)).goodsReceivedNote?.id).toBe(grnId)
  })

  test("the server refuses a delivery the order doesn't allow", async ({ page, browser }) => {
    const main = await warehouseNamed(page, "Main")
    const delivery = (productId: string, quantity: number) => ({ warehouseId: main.id, items: [{ productId, quantity }] })

    // A PO still waiting for approval: no button, and the server refuses.
    const pending = await orderGoods(browser, STOCKED_SKU, 3, "pending")
    // Its page shows no receipt until the PO is approved.
    await page.goto(`/purchase-orders/${pending.orderId}`)
    await expect(page.getByText("Pending").first()).toBeVisible()
    await expect(page.getByRole("heading", { name: "Goods received" })).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Record delivery", exact: true })).toHaveCount(0)
    const refused = await api(page).post("/goods-received-notes", { internalRequisitionId: pending.requisitionId, ...delivery(pending.productId, 1) })
    expect(refused.status()).toBe(409)
    expect(await refused.text()).toContain("GOODS_RECEIVED_NOTE_SOURCE")

    // More than was ordered, nothing at all, and more than is still outstanding.
    const order = await orderGoods(browser, STOCKED_SKU, 3)
    const tooMany = await api(page).post("/goods-received-notes", { internalRequisitionId: order.requisitionId, ...delivery(order.productId, 4) })
    expect(tooMany.status()).toBe(409)
    expect(await tooMany.text()).toContain("GOODS_RECEIVED_NOTE_QUANTITY")
    const nothing = await api(page).post("/goods-received-notes", { internalRequisitionId: order.requisitionId, ...delivery(order.productId, 0) })
    expect(nothing.status()).toBe(400)
    expect((await receiptOf(page, order.requisitionId)).goodsReceivedNote).toBeNull()

    const made = await api(page).post("/goods-received-notes", { internalRequisitionId: order.requisitionId, ...delivery(order.productId, 2) })
    expect(made.ok(), await made.text()).toBe(true)
    const { id } = (await made.json()) as { id: number }
    const extra = await api(page).post(`/goods-received-notes/${id}/deliveries`, delivery(order.productId, 2))
    expect(extra.status()).toBe(409)
    expect(await extra.text()).toContain("GOODS_RECEIVED_NOTE_QUANTITY")
    expect((await noteOf(page, id)).items[0]!.receivedQuantity).toBe(2)

    // A GRN has no edit or cancel on screen.
    await page.goto(`/goods-received-notes/${id}`)
    await expect(page.getByRole("link", { name: "Record delivery", exact: true })).toBeVisible()
    for (const label of ["Edit", "Cancel", "Delete", "Approve"]) {
      await expect(page.getByRole("button", { name: label, exact: true })).toHaveCount(0)
      await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0)
    }

    // Once goods have arrived, the order can't be cancelled.
    await asProcurement(browser, async (procurement) => {
      const cancel = await api(procurement).post(`/purchase-orders/${order.orderId}/cancel`, { reason: "Supplier closed" })
      expect(cancel.status()).toBe(409)
      expect(await cancel.text()).toContain("GOODS_ALREADY_RECEIVED")
    })
  })

  test("the Procurement Team reads the GRN but can't record a delivery", async ({ page, browser }) => {
    const order = await orderGoods(browser, STOCKED_SKU, 2)
    const grnId = await recordDelivery(page, `/purchase-orders/${order.orderId}`, { quantity: 1, invoiceNo: invoiceNo() })
    await asProcurement(browser, async (procurement) => {
      await procurement.goto(`/goods-received-notes/${grnId}`)
      await expect(procurement.getByText((await noteOf(procurement, grnId)).grnNumber).first()).toBeVisible()
      await expect(procurement.getByRole("link", { name: "Record delivery", exact: true })).toHaveCount(0)
      await expect(procurement.getByRole("link", { name: "Add serial numbers", exact: true })).toHaveCount(0)
      await procurement.goto(`/purchase-orders/${order.orderId}`)
      await expect(procurement.getByRole("heading", { name: "Goods received" })).toBeVisible()
      await expect(procurement.getByRole("link", { name: "Record delivery", exact: true })).toHaveCount(0)
      const res = await api(procurement).post(`/goods-received-notes/${grnId}/deliveries`, {
        warehouseId: (await noteOf(procurement, grnId)).deliveries[0]!.warehouseId,
        items: [{ productId: order.productId, quantity: 1 }],
      })
      expect(res.status()).toBe(403)
    })
  })
})
