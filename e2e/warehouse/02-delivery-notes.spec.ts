import { test, expect, type Browser, type Page } from "@playwright/test"

import { stateOf } from "../accounts.ts"
import { confirmAction } from "../quotations/helpers.ts"
import { STOCKED_SKU, createDraftInvoiceAsSales } from "../invoices/helpers.ts"
import { api } from "../super-admin/helpers.ts"
import {
  MAIN,
  ONE_PERSON,
  finalizeFromPage,
  keepInStock,
  member,
  onHand,
  productBySku,
  secondMember,
  warehouseNamed,
  warehouseState,
} from "./helpers.ts"

test.use({ storageState: warehouseState })

interface DropdownUser {
  id: string
  name: string
}

// A finalized invoice of the stocked product with its draft delivery note; leaves the page on the note.
async function draftDeliveryNote(page: Page, browser: Browser) {
  await keepInStock(page, STOCKED_SKU, MAIN, 2)
  await keepInStock(page, STOCKED_SKU, ONE_PERSON, 2)
  const id = await createDraftInvoiceAsSales(browser, STOCKED_SKU)
  const invoice = await finalizeFromPage(page, id)
  await page.goto(`/delivery-notes/${invoice.deliveryNote!.id}`)
  return invoice.deliveryNote!.id
}

// Picks a person (and the warehouse, for the verifier) in the note's dialog and saves.
async function pickPerson(page: Page, button: string, person: string, warehouse?: string) {
  await page.getByRole("button", { name: button, exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox").first().click()
  await page.getByRole("option", { name: person, exact: true }).click()
  if (warehouse) {
    await dialog.getByLabel("Warehouse the items leave from").click()
    await page.getByRole("option", { name: warehouse, exact: true }).click()
  }
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
}

const noteOf = (page: Page, id: number) =>
  api(page).get<{ status: string; warehouseId: number | null; itemVerifierId: string | null; deliveryMethod: string | null }>(`/delivery-notes/${id}`)

// WM-21 … WM-25, SM-37 / SM-X10.
test.describe("Warehouse Team: delivery notes", () => {
  test("in Main, one member verifies and another issues; the goods leave Main", async ({ page, browser }) => {
    const id = await draftDeliveryNote(page, browser)
    const main = await warehouseNamed(page, MAIN)

    await pickPerson(page, "Add verifier", member.name, MAIN)
    expect((await noteOf(page, id)).warehouseId).toBe(main.id)

    // Main needs two people: the verifier isn't offered as issuer, and the server refuses them.
    const verifier = (await api(page).get<DropdownUser[]>("/delivery-notes/item-issuers")).find((one) => one.name === member.name)!
    const same = await api(page).post(`/delivery-notes/${id}/issuer`, { userId: verifier.id })
    expect(same.status()).toBe(409)
    expect(await same.text()).toContain("SAME_VERIFIER_AND_ISSUER")
    await page.getByRole("button", { name: "Add issuer", exact: true }).click()
    await page.getByRole("dialog").getByRole("combobox").first().click()
    await expect(page.getByRole("option", { name: member.name, exact: true })).toHaveCount(0)
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")

    const before = await productBySku(page, STOCKED_SKU)
    await pickPerson(page, "Add issuer", secondMember.name)
    expect((await noteOf(page, id)).status).toBe("issued")

    const after = await productBySku(page, STOCKED_SKU)
    expect(onHand(after, main.id)).toBe(onHand(before, main.id) - 1)
    expect(after.stockCommitted).toBe(before.stockCommitted - 1)
    expect(after.stockAvailable).toBe(before.stockAvailable)
    await expect(page.getByRole("button", { name: /verifier|issuer/i })).toHaveCount(0)
  })

  test("in a one-person warehouse, the verifier also issues", async ({ page, browser }) => {
    const id = await draftDeliveryNote(page, browser)
    const store = await warehouseNamed(page, ONE_PERSON)
    const before = await productBySku(page, STOCKED_SKU)

    await pickPerson(page, "Add verifier", member.name, ONE_PERSON)
    await pickPerson(page, "Add issuer", member.name)
    expect((await noteOf(page, id)).status).toBe("issued")
    expect(onHand(await productBySku(page, STOCKED_SKU), store.id)).toBe(onHand(before, store.id) - 1)

    // How it goes out, then that it arrived.
    await page.getByRole("button", { name: "Set dispatch", exact: true }).click()
    await page.getByRole("dialog").getByLabel("Delivery method").fill("Company lorry")
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click()
    await expect(page.getByRole("dialog")).toBeHidden()
    await confirmAction(page, "Confirm delivered")
    expect(await noteOf(page, id)).toMatchObject({ status: "delivered", deliveryMethod: "Company lorry" })
    await expect(page.getByRole("button", { name: /Set dispatch|Change dispatch|Confirm delivered/ })).toHaveCount(0)
  })

  test("changes the verifier's warehouse before it's issued, and refuses one without the goods", async ({ page, browser }) => {
    const id = await draftDeliveryNote(page, browser)
    await pickPerson(page, "Add verifier", member.name, MAIN)
    await pickPerson(page, "Change verifier", member.name, ONE_PERSON)
    expect((await noteOf(page, id)).warehouseId).toBe((await warehouseNamed(page, ONE_PERSON)).id)

    // Replacement (from the server) holds none of the stocked product.
    const replacement = await warehouseNamed(page, "Replacement")
    const res = await api(page).post(`/delivery-notes/${id}/verifier`, { userId: (await noteOf(page, id)).itemVerifierId, warehouseId: replacement.id })
    expect(res.ok()).toBe(false)
    expect((await noteOf(page, id)).warehouseId).not.toBe(replacement.id)
  })

  test("a Sales Team member sees the note but can't set its people", async ({ page, browser }) => {
    const id = await draftDeliveryNote(page, browser)
    const sales = await browser.newContext({ storageState: stateOf("salesMember") })
    const salesPage = await sales.newPage()
    await salesPage.goto(`/delivery-notes/${id}`)
    await expect(salesPage.getByText("Status").first()).toBeVisible()
    await expect(salesPage.getByRole("button", { name: /Add verifier|Add issuer/ })).toHaveCount(0)

    const verifier = (await api(page).get<DropdownUser[]>("/delivery-notes/item-verifiers"))[0]!
    const res = await api(salesPage).post(`/delivery-notes/${id}/verifier`, { userId: verifier.id, warehouseId: (await warehouseNamed(page, MAIN)).id })
    expect(res.status()).toBe(403)
    await sales.close()
  })
})
