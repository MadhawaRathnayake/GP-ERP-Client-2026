import { test, expect, type Page } from "@playwright/test"

import { api, expectToast, openAdmin } from "../super-admin/helpers.ts"
import { adminState, newWarehouseName, type Warehouse } from "./helpers.ts"

test.use({ storageState: adminState })

const warehouseNamed = async (page: Page, name: string) =>
  (await api(page).get<Warehouse[]>("/warehouses?includeDeleted=true")).find((one) => one.name === name)!

async function createWarehouse(page: Page, name: string) {
  await openAdmin(page, "warehouses")
  await page.getByRole("button", { name: "New warehouse" }).click()
  await page.getByRole("dialog").getByLabel("Name").fill(name)
  await page.getByRole("dialog").getByRole("button", { name: "Create warehouse" }).click()
  await expectToast(page, `Created warehouse ${name}`)
  return warehouseNamed(page, name)
}

// AD-10 … AD-12. A deleted warehouse is only marked deleted, and the test restores it.
test.describe("System Administrator: warehouses", () => {
  test("creates a warehouse that needs two people for delivery notes", async ({ page }) => {
    const warehouse = await createWarehouse(page, await newWarehouseName(page))
    expect(warehouse.separateVerifierAndIssuer).toBe(true)
    expect(warehouse.isDeleted).toBe(false)
  })

  test("renames a warehouse and lets one person run it", async ({ page }) => {
    const warehouse = await createWarehouse(page, await newWarehouseName(page))
    const renamed = await newWarehouseName(page)
    await openAdmin(page, "warehouses")
    await page.getByRole("button", { name: `Edit ${warehouse.name}` }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Name").fill(renamed)
    await dialog.getByLabel("Delivery notes need two people").uncheck()
    await dialog.getByRole("button", { name: "Save" }).click()
    await expectToast(page, `Saved warehouse ${renamed}`)

    const saved = (await api(page).get<Warehouse[]>("/warehouses")).find((one) => one.id === warehouse.id)
    expect(saved?.name).toBe(renamed)
    expect(saved?.separateVerifierAndIssuer).toBe(false)
  })

  test("deletes a warehouse holding no stock, then restores it", async ({ page }) => {
    const warehouse = await createWarehouse(page, await newWarehouseName(page))
    await openAdmin(page, "warehouses")
    await page.getByRole("button", { name: `Delete ${warehouse.name}` }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Delete warehouse" }).click()
    await expectToast(page, "Deleted the warehouse")
    expect((await warehouseNamed(page, warehouse.name)).isDeleted).toBe(true)
    expect((await api(page).get<Warehouse[]>("/warehouses")).some((one) => one.id === warehouse.id)).toBe(false)

    const res = await api(page).patch(`/warehouses/${warehouse.id}`, { isDeleted: false })
    expect(res.ok(), await res.text()).toBe(true)
    expect((await warehouseNamed(page, warehouse.name)).isDeleted).toBe(false)
  })
})
