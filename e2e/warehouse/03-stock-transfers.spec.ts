import { test, expect, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { STOCKED_SKU } from "../invoices/helpers.ts"
import { confirmAction } from "../quotations/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import { MAIN, ONE_PERSON, chooseWarehouse, keepInStock, onHand, productBySku, warehouseNamed, warehouseState } from "./helpers.ts"

test.use({ storageState: warehouseState })

// Creates a transfer of the stocked product from Main to the one-person store through the form. Returns its id.
async function createTransfer(page: Page, quantity: number) {
  await page.goto("/stock-transfers/create")
  await chooseWarehouse(page, "From", MAIN)
  await chooseWarehouse(page, "To", ONE_PERSON)
  await page.getByPlaceholder("e.g. Stock for the repair team").fill("Stock for the Polonnaruwa showroom")
  await page.getByRole("button", { name: "Add products" }).click()
  await page.getByRole("dialog").getByPlaceholder("Search products…").fill(STOCKED_SKU)
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click()
  await page.keyboard.press("Escape")
  await page.getByRole("row", { name: new RegExp(STOCKED_SKU) }).getByRole("textbox").fill(String(quantity))
  await page.getByRole("button", { name: "Create", exact: true }).click()
  await expect(page).toHaveURL(/\/stock-transfers\/\d+$/)
  return Number(page.url().split("/").pop())
}

// Sends or receives every unit left on the transfer's line, through the TC21 page.
async function moveAll(page: Page, id: number, mode: "send" | "receive", quantity: number) {
  const word = mode === "send" ? "Send" : "Receive"
  await page.goto(`/stock-transfers/${id}/${mode}`)
  await page.getByRole("textbox", { name: `How many ${STOCKED_SKU}` }).fill(String(quantity))
  await page.getByRole("button", { name: `${word} ${quantity} unit(s)` }).click()
  await page.getByRole("dialog").getByRole("button", { name: word, exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/stock-transfers/${id}$`))
}

const statusOf = async (page: Page, id: number) => (await api(page).get<{ status: string }>(`/stock-transfers/${id}`)).status

// WM-28, WM-29, WM-32, WM-34, with the Director's approval (on for stock transfers, SA-10).
test.describe("Warehouse Team: stock transfers", () => {
  test("moves stock from Main to Polonnaruwa: create, approve, send, receive", async ({ page, browser }) => {
    await keepInStock(page, STOCKED_SKU, MAIN, 4)
    const main = await warehouseNamed(page, MAIN)
    const store = await warehouseNamed(page, ONE_PERSON)
    const before = await productBySku(page, STOCKED_SKU)

    const id = await createTransfer(page, 2)
    expect(await statusOf(page, id)).toBe("pending")
    // A Warehouse Team member doesn't approve.
    await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0)
    expect((await api(page).post(`/stock-transfers/${id}/approve`, {})).status()).toBe(403)

    const director = await browser.newContext({ storageState: stateOf("director") })
    const directorPage = await director.newPage()
    await directorPage.goto(`/stock-transfers/${id}`)
    await confirmAction(directorPage, "Approve")
    await director.close()
    expect(await statusOf(page, id)).toBe("approved")

    await moveAll(page, id, "send", 2)
    expect(await statusOf(page, id)).toBe("inTransit")
    const sent = await productBySku(page, STOCKED_SKU)
    expect(onHand(sent, main.id)).toBe(onHand(before, main.id) - 2)

    await moveAll(page, id, "receive", 2)
    expect(await statusOf(page, id)).toBe("completed")
    const after = await productBySku(page, STOCKED_SKU)
    expect(onHand(after, store.id)).toBe(onHand(before, store.id) + 2)
    expect(onHand(after, main.id)).toBe(onHand(before, main.id) - 2)
  })

  test("refuses to move more than the source's free stock", async ({ page }) => {
    const product = await productBySku(page, STOCKED_SKU)
    const main = await warehouseNamed(page, MAIN)
    const store = await warehouseNamed(page, ONE_PERSON)
    const res = await api(page).post("/stock-transfers", {
      fromWarehouseId: main.id,
      toWarehouseId: store.id,
      remarks: null,
      items: [{ productId: product.id, quantity: onHand(product, main.id) + 1000 }],
    })
    expect(res.ok()).toBe(false)
    expect(res.status()).toBeLessThan(500)
  })
})
