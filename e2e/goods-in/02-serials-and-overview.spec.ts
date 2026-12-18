import { test, expect } from "@playwright/test"

import { SERIAL_SKU } from "../invoices/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import { warehouseState } from "../warehouse/helpers.ts"
import { asProcurement, noteOf, orderGoods, recordDelivery } from "./helpers.ts"

test.use({ storageState: warehouseState })

const invoiceNo = () => `INV-${String(Date.now()).slice(-6)}`

// WM-10; SP-32, SP-33, SP-35.
test.describe("Warehouse Team: serial numbers and the purchase overview", () => {
  test("goods in without serials, then their serials scanned on the TC21", async ({ page, browser }) => {
    const order = await orderGoods(browser, SERIAL_SKU, 2)
    const grnId = await recordDelivery(page, `/purchase-orders/${order.orderId}`, { quantity: 2, invoiceNo: invoiceNo() })
    let note = await noteOf(page, grnId)
    expect(note.status).toBe("finalizedWithoutSerials")
    expect(note.items[0]).toMatchObject({ serialsEntered: 0, serialsMissing: 2 })
    await expect(page.getByText("Finalized without S/Ns").first()).toBeVisible()

    await page.getByRole("link", { name: "Add serial numbers", exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/goods-received-notes/${grnId}/serials$`))
    await page.getByRole("combobox", { name: "Warehouse the units are in" }).click()
    await page.getByRole("option", { name: "Main", exact: true }).click()
    const serials = [0, 1].map((n) => `2412${String(Date.now() + n).slice(-7)}`)
    const scanBox = page.getByPlaceholder("Scan a serial number")
    for (const serial of serials) {
      await expect(scanBox).toBeEnabled()
      await scanBox.fill(serial)
      await scanBox.press("Enter")
      await expect(page.getByRole("status").filter({ hasText: serial })).toBeVisible()
    }
    await page.getByRole("button", { name: "Save 2 serial number(s)" }).click()
    await expect(page.getByText("Every unit received so far has its serial number.")).toBeVisible()

    note = await noteOf(page, grnId)
    expect(note.status).toBe("completed")
    expect(note.items[0]).toMatchObject({ serialsEntered: 2, serialsMissing: 0 })
    const { data } = await api(page).get<{ data: { serialNumber: string; status: string }[] }>(`/serial-items?q=${serials[0]}`)
    expect(data.map((unit) => unit.serialNumber)).toContain(serials[0])

    // A serial already in the system is refused by the server.
    const again = await api(page).post(`/goods-received-notes/${grnId}/serials`, {
      warehouseId: note.deliveries[0]!.warehouseId,
      productId: order.productId,
      units: [{ serialNumber: serials[0] }],
    })
    expect(again.ok()).toBe(false)
  })

  test("the GRN list shows it under its status tab", async ({ page, browser }) => {
    const order = await orderGoods(browser, SERIAL_SKU, 1)
    const grnId = await recordDelivery(page, `/purchase-orders/${order.orderId}`, { quantity: 1, invoiceNo: invoiceNo() })
    const { grnNumber } = await noteOf(page, grnId)
    await page.goto(`/goods-received-notes?q=${grnNumber}`)
    await expect(page.getByRole("link", { name: "Create", exact: false })).toHaveCount(0)
    await expect(page.getByText(grnNumber).first()).toBeVisible()
    await page.getByRole("navigation", { name: "Status" }).getByRole("button", { name: /Finalized without S\/Ns/ }).click()
    await expect(page.getByText(grnNumber).first()).toBeVisible()
  })

  test("the Procurement Team finds the order, its PO and its GRN in the purchase overview", async ({ page, browser }) => {
    const order = await orderGoods(browser, SERIAL_SKU, 2)
    const supplierInvoice = invoiceNo()
    const grnId = await recordDelivery(page, `/purchase-orders/${order.orderId}`, { quantity: 1, invoiceNo: supplierInvoice })
    const { grnNumber } = await noteOf(page, grnId)

    await asProcurement(browser, async (procurement) => {
      const found = await api(procurement).get<{ data: { id: number }[] }>(`/procurement-orders?q=${supplierInvoice}`)
      expect(found.data.map((row) => row.id)).toContain(order.requisitionId)

      await procurement.goto(`/purchase-overview?q=${order.requisitionNumber}`)
      await expect(procurement.getByText(grnNumber).first()).toBeVisible()
      await procurement.goto(`/purchase-overview/${order.requisitionId}`)
      await expect(procurement.getByText(order.requisitionNumber).first()).toBeVisible()
      await expect(procurement.getByText(grnNumber).first()).toBeVisible()
      await expect(procurement.getByText(supplierInvoice).first()).toBeVisible()
    })
  })
})
