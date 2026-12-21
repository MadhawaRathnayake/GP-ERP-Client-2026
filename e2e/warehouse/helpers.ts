import { expect, type Page } from "@playwright/test"

import { accountOf, stateOf } from "../accounts.ts"
import { api } from "../super-admin/helpers.ts"

// The Warehouse Team tests: docs/use-cases.md, section 13 (WM-*), signed in as the first Warehouse Team member of
// e2e/accounts.ts. "Main" needs two people on a delivery note; "Polonnaruwa" (accounts.setup.ts) lets one person do both.
export const warehouseState = stateOf("warehouseMember")
export const member = accountOf("warehouseMember").people[0]!
export const secondMember = accountOf("warehouseMember").people[1]!
export const MAIN = "Main"
export const ONE_PERSON = "Polonnaruwa"

export interface Warehouse {
  id: number
  name: string
}
export interface Product {
  id: string
  sku: string
  stockAvailable: number
  stockCommitted: number
  stockOnHand: { warehouseId: number; onHand: number }[]
}
export interface Invoice {
  id: number
  status: string
  deliveryNote: { id: number; deliveryNoteNumber: string; status: string } | null
}

export const warehouseNamed = async (page: Page, name: string) =>
  (await api(page).get<Warehouse[]>("/warehouses")).find((one) => one.name === name)!

export async function productBySku(page: Page, sku: string) {
  const { data } = await api(page).get<{ data: Product[] }>(`/products?sku=${sku}`)
  return api(page).get<Product>(`/products/${data.find((one) => one.sku === sku)!.id}`)
}

export const onHand = (product: Product, warehouseId: number) =>
  product.stockOnHand.find((level) => level.warehouseId === warehouseId)?.onHand ?? 0

// A new serial-numbered unit counted into the warehouse (PRODUCTS.ADJUST_STOCK), so each test has a unit of its own to
// sell however many earlier runs sold. Serials as on Deye's label, made unique by the time.
export async function addSerialUnit(page: Page, sku: string, warehouse: string) {
  const product = await productBySku(page, sku)
  const serialNumber = `2412${String(Date.now()).slice(-7)}`
  const res = await api(page).post(`/products/${product.id}/stock-adjustments`, {
    warehouseId: (await warehouseNamed(page, warehouse)).id,
    reason: "Found in the stock count",
    add: [{ serialNumber }],
  })
  expect(res.ok(), await res.text()).toBe(true)
  return serialNumber
}

// Counts stock of a quantity product into the warehouse when it holds fewer than `atLeast`, as the stock count would.
export async function keepInStock(page: Page, sku: string, warehouse: string, atLeast: number) {
  const product = await productBySku(page, sku)
  const { id } = await warehouseNamed(page, warehouse)
  if (onHand(product, id) >= atLeast) return
  const res = await api(page).post(`/products/${product.id}/stock-adjustments`, {
    warehouseId: id,
    reason: "Stock count",
    quantity: atLeast * 2,
  })
  expect(res.ok(), await res.text()).toBe(true)
}

// Picks a warehouse in a WarehouseSelect found by its label.
export async function chooseWarehouse(page: Page, label: string, name: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click()
  await page.getByRole("option", { name, exact: true }).click()
}

// Scans a code the way the TC21 types it: the characters, then Enter.
export async function scan(page: Page, code: string) {
  const input = page.getByRole("textbox", { name: "Serial number" })
  await expect(input).toBeEnabled()
  await input.fill(code)
  await input.press("Enter")
}

// Opens the draft invoice's scan page with its units coming from the warehouse.
export async function openScanPage(page: Page, invoiceId: number, warehouse = MAIN) {
  await page.goto(`/invoices/${invoiceId}/serials`)
  const select = page.getByLabel("Warehouse the units come from")
  // The phone remembers the last warehouse; pick it again unless it's already the one.
  if (!(await select.innerText()).includes(warehouse)) await chooseWarehouse(page, "Warehouse the units come from", warehouse)
}

// Adds the item preparer (the member who signed in) when the invoice has none, then finalizes it.
export async function finalizeFromPage(page: Page, invoiceId: number) {
  await page.goto(`/invoices/${invoiceId}`)
  const addPreparer = page.getByRole("button", { name: "Add item preparer", exact: true })
  await expect(addPreparer.or(page.getByRole("button", { name: "Change item preparer", exact: true }))).toBeVisible()
  if (await addPreparer.isVisible()) {
    await addPreparer.click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("combobox").click()
    await page.getByRole("option", { name: member.name, exact: true }).click()
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect(dialog).toBeHidden()
  }
  const label = "Finalize & create delivery note"
  await page.getByRole("button", { name: label, exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: label, exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  const invoice = await api(page).get<Invoice>(`/invoices/${invoiceId}`)
  expect(invoice.deliveryNote?.status).toBe("draft")
  return invoice
}
