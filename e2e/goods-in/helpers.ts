import { expect, type Browser, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { ensureSupplier } from "../procurement/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import { productBySku } from "../warehouse/helpers.ts"

// Goods in: docs/use-cases.md, section 13 (WM-5 … WM-13, WM-R1) and section 11 (SP-29 … SP-38), signed in as the first
// Warehouse Team member. The orders are made by the Procurement Team and approved by the Director, through the API:
// their screens are tested in e2e/procurement.

export interface Receipt {
  internalRequisitionId: number
  lines: { productId: string; orderedQuantity: number; receivedQuantity: number; outstandingQuantity: number }[]
  goodsReceivedNote: { id: number; grnNumber: string; status: string } | null
  blockedReason: string | null
}
export interface GoodsReceivedNote {
  id: number
  grnNumber: string
  status: string
  internalRequisitionId: number
  items: { productId: string; receivedQuantity: number; outstandingQuantity: number; serialsEntered: number; serialsMissing: number }[]
  deliveries: { deliveryNo: number; supplierInvoiceNumber: string | null; warehouseId: number }[]
}
export interface Order {
  requisitionId: number
  requisitionNumber: string
  orderId: number | null
  productId: string
}

export const receiptOf = (page: Page, requisitionId: number) => api(page).get<Receipt>(`/goods-received-notes/orders/${requisitionId}`)
export const noteOf = (page: Page, id: number) => api(page).get<GoodsReceivedNote>(`/goods-received-notes/${id}`)

async function inSession<T>(browser: Browser, key: "procurementMember" | "director", act: (page: Page) => Promise<T>) {
  const context = await browser.newContext({ storageState: stateOf(key) })
  try {
    return await act(await context.newPage())
  } finally {
    await context.close()
  }
}
export const asProcurement = <T>(browser: Browser, act: (page: Page) => Promise<T>) => inSession(browser, "procurementMember", act)
export const asDirector = <T>(browser: Browser, act: (page: Page) => Promise<T>) => inSession(browser, "director", act)

async function ok(res: { ok(): boolean; text(): Promise<string>; json(): Promise<unknown> }) {
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()) as { id: number; internalRequisitionNumber?: string }
}

// An order for `quantity` of the product to the test supplier. `stage`: how far it has gone. A local order ends with
// its PO ("pending" or "approved"); an international one has no PO and stops at its approved IR.
export async function orderGoods(
  browser: Browser,
  sku: string,
  quantity: number,
  stage: "pending" | "approved" | "international" = "approved",
): Promise<Order> {
  const { requisitionId, requisitionNumber, productId, supplierId } = await asProcurement(browser, async (page) => {
    const supplier = await ensureSupplier(page)
    const product = await productBySku(page, sku)
    const ir = await ok(
      await api(page).post("/internal-requisitions", {
        supplierId: supplier.id,
        isInternational: stage === "international",
        items: [{ productId: product.id, quantity }],
      }),
    )
    return { requisitionId: ir.id, requisitionNumber: ir.internalRequisitionNumber!, productId: product.id, supplierId: supplier.id }
  })
  await asDirector(browser, async (page) => ok(await api(page).post(`/internal-requisitions/${requisitionId}/approve`, {})))
  if (stage === "international") return { requisitionId, requisitionNumber, orderId: null, productId }

  const orderId = await asProcurement(browser, async (page) => {
    const po = await ok(
      await api(page).post("/purchase-orders", {
        internalRequisitionId: requisitionId,
        supplierId,
        purchaseOrderDate: new Date().toISOString().slice(0, 10),
        items: [{ productId, quantity, unitPrice: 225000 }],
      }),
    )
    return po.id
  })
  if (stage === "approved") await asDirector(browser, async (page) => ok(await api(page).post(`/purchase-orders/${orderId}/approve`, {})))
  return { requisitionId, requisitionNumber, orderId, productId }
}

// The Record delivery form from the order's page: into the warehouse, `quantity` of its one line. Returns the GRN's id.
export async function recordDelivery(page: Page, orderPath: string, { quantity, warehouse = "Main", invoiceNo }: { quantity: number; warehouse?: string; invoiceNo: string }) {
  await page.goto(orderPath)
  await page.getByRole("link", { name: "Record delivery", exact: true }).click()
  await expect(page).toHaveURL(/\/goods-received-notes\/create\?internalRequisitionId=\d+/)
  await page.getByRole("textbox", { name: "Supplier invoice number" }).fill(invoiceNo)
  await page.getByRole("combobox", { name: /Warehouse the goods arrived at/ }).click()
  await page.getByRole("option", { name: warehouse, exact: true }).click()
  await page.getByRole("textbox", { name: "Received now" }).fill(String(quantity))
  await page.getByRole("button", { name: "Record delivery", exact: true }).first().click()
  await expect(page).toHaveURL(/\/goods-received-notes\/\d+$/)
  return Number(page.url().split("/").pop())
}
