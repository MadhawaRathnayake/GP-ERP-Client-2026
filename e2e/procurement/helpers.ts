import { expect, type Browser, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { STOCKED_SKU } from "../invoices/helpers.ts"
import { api } from "../super-admin/helpers.ts"

// The Procurement Team tests: docs/use-cases.md, section 11 (SP-*), signed in as the first Procurement Team member of
// e2e/accounts.ts. Approval is on for IRs and POs (accounts.setup.ts); the Director approves.
export const procurementState = stateOf("procurementMember")
export const ORDER_SKU = STOCKED_SKU

// The supplier the orders go to, made once by the Procurement Team and reused by every run.
export const TEST_SUPPLIER = { code: "AP-09001", name: "Lanka Solar Imports (Pvt) Ltd", phones: ["+94112233445"] }

export interface Requisition {
  id: number
  internalRequisitionNumber: string
  supplierId: string
  status: string
  isInternational: boolean
  items: { productId: string; quantity: number }[]
  purchaseOrder: { id: number; purchaseOrderNumber: string; status: string } | null
  approvals: { decision: string; reason: string | null }[]
}
export interface Order {
  id: number
  purchaseOrderNumber: string
  status: string
  internalRequisitionId: number
  grandTotal: number | string
  items: { productId: string; quantity: number; unitPrice: number | string }[]
}

// GET /suppliers?q= doesn't match a supplier's code, though its docs say so; the name is matched.
export async function ensureSupplier(page: Page) {
  const found = (await api(page).get<{ data: { id: string; code: string }[] }>(`/suppliers?q=${encodeURIComponent(TEST_SUPPLIER.name)}`)).data.find(
    (one) => one.code === TEST_SUPPLIER.code,
  )
  if (found) return found
  const res = await api(page).post("/suppliers", {
    ...TEST_SUPPLIER,
    email: "orders@example.com",
    city: "Colombo",
    country: "LKA",
    houseNumber: null,
    street: null,
    district: null,
    province: null,
    vatNumber: null,
    tinNumber: null,
    pvNumber: null,
  })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()) as { id: string; code: string }
}

// Raises an IR through the form: the test supplier, the stocked product. Returns its id.
export async function createRequisition(page: Page, { quantity = 5, international = false } = {}) {
  await ensureSupplier(page)
  await page.goto("/internal-requisitions/create")
  await page.getByRole("button", { name: "Supplier", exact: true }).click()
  const suppliers = page.getByRole("dialog")
  await suppliers.getByPlaceholder("Search name, code, city, phone…").fill(TEST_SUPPLIER.code)
  await suppliers.getByRole("button", { name: "Select", exact: true }).first().click()
  if (international) await page.getByRole("checkbox", { name: "International" }).check()
  await page.getByRole("button", { name: /Add the products/ }).click()
  await page.getByRole("dialog").getByPlaceholder("Search products…").fill(ORDER_SKU)
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click()
  await page.keyboard.press("Escape")
  await page.getByRole("textbox", { name: "Order qty" }).fill(String(quantity))
  await page.getByRole("button", { name: "Create internal requisition" }).click()
  await expect(page).toHaveURL(/\/internal-requisitions\/\d+$/)
  return Number(page.url().split("/").pop())
}

export const requisitionOf = (page: Page, id: number) => api(page).get<Requisition>(`/internal-requisitions/${id}`)
export const orderOf = (page: Page, id: number) => api(page).get<Order>(`/purchase-orders/${id}`)

// Does something as the Director in a session of their own.
export async function asDirector(browser: Browser, act: (page: Page) => Promise<void>) {
  const director = await browser.newContext({ storageState: stateOf("director") })
  try {
    await act(await director.newPage())
  } finally {
    await director.close()
  }
}

// Fills a reason dialog (Reject, Cancel) and confirms it.
export async function giveReason(page: Page, label: string, reason: string) {
  await page.getByRole("button", { name: label, exact: true }).click()
  await page.getByRole("dialog").getByLabel("Reason").fill(reason)
  await page.getByRole("dialog").getByRole("button", { name: label, exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
}
