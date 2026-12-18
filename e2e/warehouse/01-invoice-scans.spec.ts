import { test, expect } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { SERIAL_SKU, STOCKED_SKU, createDraftInvoiceAsSales } from "../invoices/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import { MAIN, addSerialUnit, finalizeFromPage, keepInStock, openScanPage, productBySku, scan, warehouseState } from "./helpers.ts"

test.use({ storageState: warehouseState })

// WM-14 … WM-19, and SM-31 / SM-X7 / SM-X9: the Sales Team makes the draft invoice, the warehouse scans and finalizes it.
test.describe("Warehouse Team: scanning an invoice's units", () => {
  test("scans the serial-numbered unit, then finalizes the invoice", async ({ page, browser }) => {
    const serial = await addSerialUnit(page, SERIAL_SKU, MAIN)
    const id = await createDraftInvoiceAsSales(browser, SERIAL_SKU)

    await page.goto(`/invoices/${id}`)
    await expect(page.getByRole("button", { name: "Finalize & create delivery note" })).toBeDisabled()
    await page.getByRole("link", { name: "Scan serial numbers (1 to go)" }).click()
    await openScanPage(page, id)
    await expect(page.getByText("1 unit(s) still to scan")).toBeVisible()

    await scan(page, serial)
    await expect(page.getByText(`${serial} (${SERIAL_SKU}) added`)).toBeVisible()
    await expect(page.getByText("Every required unit is scanned: the invoice can be finalized.")).toBeVisible()

    const before = await productBySku(page, SERIAL_SKU)
    await finalizeFromPage(page, id)
    const after = await productBySku(page, SERIAL_SKU)
    // Finalizing commits the unit: no longer for sale, still in the warehouse until the delivery note is issued.
    expect(after.stockCommitted).toBe(before.stockCommitted + 1)
  })

  test("takes a wrong scan off, freeing the unit", async ({ page, browser }) => {
    const serial = await addSerialUnit(page, SERIAL_SKU, MAIN)
    const id = await createDraftInvoiceAsSales(browser, SERIAL_SKU)
    await openScanPage(page, id)
    await scan(page, serial)
    await expect(page.getByText(`${serial} (${SERIAL_SKU}) added`)).toBeVisible()

    await page.getByRole("button", { name: `Take ${serial} off` }).click()
    await expect(page.getByRole("button", { name: `Take ${serial} off` })).toHaveCount(0)
    await expect(page.getByText("1 unit(s) still to scan")).toBeVisible()
  })

  test("refuses a unit already scanned on another draft", async ({ page, browser }) => {
    const serial = await addSerialUnit(page, SERIAL_SKU, MAIN)
    await addSerialUnit(page, SERIAL_SKU, MAIN)
    const first = await createDraftInvoiceAsSales(browser, SERIAL_SKU)
    const second = await createDraftInvoiceAsSales(browser, SERIAL_SKU)

    await openScanPage(page, first)
    await scan(page, serial)
    await expect(page.getByText(`${serial} (${SERIAL_SKU}) added`)).toBeVisible()

    await openScanPage(page, second)
    await scan(page, serial)
    await expect(page.getByText(`${serial} (${SERIAL_SKU}) added`)).toHaveCount(0)
    await expect(page.getByText("1 unit(s) still to scan")).toBeVisible()
    await expect(page.getByRole("button", { name: `Take ${serial} off` })).toHaveCount(0)
  })

  test("adds a serial the system doesn't know only after a second identical scan", async ({ page, browser }) => {
    await keepInStock(page, STOCKED_SKU, MAIN, 2)
    const id = await createDraftInvoiceAsSales(browser, STOCKED_SKU)
    await openScanPage(page, id)
    // The stocked product isn't serial-tracked: its serial is optional, so nothing is left to scan.
    await expect(page.getByText("Every required unit is scanned: the invoice can be finalized.")).toBeVisible()

    const serial = `2412${String(Date.now()).slice(-7)}`
    await scan(page, serial)
    await expect(page.getByText(`${serial} isn't in the system yet.`)).toBeVisible()
    await expect(page.getByRole("button", { name: `Take ${serial} off` })).toHaveCount(0)

    await scan(page, serial)
    await expect(page.getByText(`${serial} (${STOCKED_SKU}) added as a new serial number`)).toBeVisible()
    await expect(page.getByRole("button", { name: `Take ${serial} off` })).toBeVisible()
  })

  test("a Sales Team member can't scan or finalize", async ({ page, browser }) => {
    await keepInStock(page, STOCKED_SKU, MAIN, 2)
    const id = await createDraftInvoiceAsSales(browser, STOCKED_SKU)

    const sales = await browser.newContext({ storageState: stateOf("salesMember") })
    const salesPage = await sales.newPage()
    await salesPage.goto(`/invoices/${id}`)
    // A draft it may edit: the page has loaded.
    await expect(salesPage.getByRole("link", { name: "Edit", exact: true })).toBeVisible()
    await expect(salesPage.getByRole("button", { name: "Finalize & create delivery note" })).toHaveCount(0)
    await expect(salesPage.getByRole("link", { name: /serial numbers/ })).toHaveCount(0)

    expect((await api(salesPage).post(`/invoices/${id}/finalize`, {})).status()).toBe(403)
    expect((await api(salesPage).post(`/invoices/${id}/serials/scan`, { code: "X", warehouseId: 1 })).status()).toBe(403)
    await sales.close()
  })
})
