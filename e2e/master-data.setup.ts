import { test as setup, expect, request, type APIRequestContext } from "@playwright/test"

import { stateOf } from "./accounts.ts"

// Step 3 of the chain: the master data every document test picks from, each made by the user whose job it is
// (docs/use-cases.md, "Shared test set-up"). Safe to run again: what exists is kept, stock is only added when a
// product has none.

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3001/api/v1"

// Products and customers like the company's own (SKUs in its format, prices near its December 2026 invoices), so the
// data left after a run reads as real. The SKUs and customer codes are ones the old system never used.
export const TEST_CATEGORY = "Solar Inverters"
// In stock in Main and Kandy Warehouse; serial-tracked with units in both; none in stock.
export const TEST_PRODUCTS = {
  stocked: {
    sku: "INVSOLDY05K1PXX",
    title: "Deye 5kW Single Phase Hybrid Inverter (SUN-5K-SG04LP1)",
    manufacturer: "Deye",
    price: 285000,
    cost: 228000,
    trackingType: "quantity",
  },
  serial: {
    sku: "INVSOLDY10K3PXX",
    title: "Deye 10kW Three Phase Hybrid Inverter (SUN-10K-SG04LP3)",
    manufacturer: "Deye",
    price: 545000,
    cost: 436000,
    trackingType: "serial",
  },
  empty: {
    sku: "INVSOLGW03KMSXX",
    title: "GoodWe 3kW Single Phase On-Grid Inverter (GW3000-MS)",
    manufacturer: "GoodWe",
    price: 142000,
    cost: 113600,
    trackingType: "quantity",
  },
} as const
export const TEST_CUSTOMERS = [
  {
    code: "AR-09001",
    type: "B2C",
    title: "Mr.",
    name: "Nuwan Jayasinghe",
    email: "nuwan.jayasinghe@example.com",
    phones: ["+94771234567"],
    houseNumber: "45",
    street: "Temple Road",
    city: "Kurunegala",
    district: "Kurunegala",
    province: "North Western",
  },
  {
    code: "AR-09002",
    type: "B2B",
    title: "M/s.",
    name: "Lanka Sun Solutions (Pvt) Ltd",
    email: "info@example.com",
    phones: ["+94112345678"],
    houseNumber: "12/3",
    street: "Kandy Road",
    city: "Kadawatha",
    district: "Gampaha",
    province: "Western",
    contactPerson: "Mr. Chaminda Fernando",
    contactPhones: ["+94712345678"],
    vatNumber: "114567890-7000",
    tinNumber: "114567890",
    isCommissioned: true,
  },
] as const

interface Named {
  id: string | number
  name: string
}
interface Product {
  id: string
  sku: string
  stockOnHand: { warehouseId: number; onHand: number }[]
}

async function call<T>(api: APIRequestContext, method: "get" | "post", path: string, data?: unknown) {
  const res = await api[method](`${apiUrl}${path}`, data === undefined ? undefined : { data })
  expect(res.ok(), `${method.toUpperCase()} ${path}: ${res.status()} ${await res.text()}`).toBe(true)
  return (await res.json()) as T
}

setup("make the test category, products, stock and customers", async () => {
  const procurement = await request.newContext({ storageState: stateOf("procurementAdmin") })
  const warehouse = await request.newContext({ storageState: stateOf("warehouseAdmin") })
  const sales = await request.newContext({ storageState: stateOf("salesMember") })

  // Category and products: the Procurement admin (PRODUCTS.CREATE, CATEGORY.CREATE).
  const categories = await call<Named[]>(procurement, "get", "/categories")
  const category =
    categories.find((one) => one.name === TEST_CATEGORY) ??
    (await call<Named>(procurement, "post", "/categories", { name: TEST_CATEGORY }))

  const products: Record<keyof typeof TEST_PRODUCTS, Product> = {} as never
  for (const [key, product] of Object.entries(TEST_PRODUCTS) as [keyof typeof TEST_PRODUCTS, (typeof TEST_PRODUCTS)[keyof typeof TEST_PRODUCTS]][]) {
    const found = (await call<{ data: Product[] }>(procurement, "get", `/products?sku=${product.sku}`)).data.find(
      (one) => one.sku === product.sku,
    )
    const made =
      found ??
      (await call<Product>(procurement, "post", "/products", {
        ...product,
        categoryId: category.id,
        countryOfOrigin: "China",
        warrantyMonths: 60,
      }))
    products[key] = await call<Product>(procurement, "get", `/products/${made.id}`)
  }

  // Stock: the Warehouse admin (PRODUCTS.ADJUST_STOCK), only where a product has none yet.
  const warehouses = await call<Named[]>(warehouse, "get", "/warehouses")
  const main = warehouses.find((one) => one.name === "Main")!
  const north = warehouses.find((one) => one.name === "Kandy Warehouse")!
  const reason = "Opening stock count"
  if (products.stocked.stockOnHand.length === 0) {
    await call(warehouse, "post", `/products/${products.stocked.id}/stock-adjustments`, { warehouseId: main.id, reason, quantity: 50 })
    await call(warehouse, "post", `/products/${products.stocked.id}/stock-adjustments`, { warehouseId: north.id, reason, quantity: 10 })
  }
  if (products.serial.stockOnHand.length === 0) {
    // Serials as on Deye's label: year and month made, then a running number (made unique by the run's time).
    const run = Date.now() % 100_000
    const units = (first: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({ serialNumber: `2411${String(run * 10 + first + i).padStart(6, "0")}` }))
    await call(warehouse, "post", `/products/${products.serial.id}/stock-adjustments`, { warehouseId: main.id, reason, add: units(0, 5) })
    await call(warehouse, "post", `/products/${products.serial.id}/stock-adjustments`, { warehouseId: north.id, reason, add: units(5, 3) })
  }

  // Customers: the Sales member (CUSTOMERS.CREATE).
  for (const customer of TEST_CUSTOMERS) {
    const found = (await call<{ data: { code: string }[] }>(sales, "get", `/customers?q=${customer.code}`)).data.some(
      (one) => one.code === customer.code,
    )
    if (!found) await call(sales, "post", "/customers", { ...customer, country: "LKA" })
  }

  await Promise.all([procurement.dispose(), warehouse.dispose(), sales.dispose()])
})
