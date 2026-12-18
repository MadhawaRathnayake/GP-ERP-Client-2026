import { test, expect, type Page } from "@playwright/test"

import { api, choose, openAdmin, superAdminState } from "./helpers.ts"

test.use({ storageState: superAdminState })

interface Settings {
  currency: string
  country: string
  timezone: string
  vatRate: number | string
  vatMethod: "flat" | "perProduct"
  afterSalesEmailCc: string[]
}

// Fills one setting with a value it must refuse, presses Save and checks the server still has what it had.
async function expectRefused(page: Page, label: string, value: string) {
  await openAdmin(page, "settings")
  const before = await api(page).get<Settings>("/settings")
  await page.getByLabel(label).fill(value)
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible()
  const after = await api(page).get<Settings>("/settings")
  // The settings only: the response's serverTime is the server's clock, different on every request.
  const saved = (s: Settings) => [s.currency, s.country, s.timezone, Number(s.vatRate), s.vatMethod, s.afterSalesEmailCc]
  expect(saved(after)).toEqual(saved(before))
}

// SA-1, SA-2, SA-3, SA-15, SA-16: the company set-up the rest of the tests expect (LKR, Sri Lanka, Asia/Colombo, VAT 18 %).
test.describe("Super Admin: company settings", () => {
  test("sets currency, country, time zone, VAT rate and the after-sales email copies", async ({ page }) => {
    await openAdmin(page, "settings")

    await page.getByLabel("Currency").fill("LKR")
    await choose(page, "Country", "Sri Lanka")
    await page.getByLabel("Time zone").fill("Asia/Colombo")
    await page.getByLabel("VAT rate").fill("18")
    await page.getByLabel("Copy to").fill("aftersales@gunda-power.test\nservice.manager@gunda-power.test")
    // Save shows only when something changed: on a later run the settings may already hold these values.
    const save = page.getByRole("button", { name: "Save changes" })
    if (await save.isVisible()) {
      await save.click()
      await expect(save).toBeHidden()
    }

    const saved = await api(page).get<Settings>("/settings")
    expect(saved.currency).toBe("LKR")
    expect(saved.country).toBe("LKA")
    expect(saved.timezone).toBe("Asia/Colombo")
    expect(Number(saved.vatRate)).toBe(18)
    expect(saved.afterSalesEmailCc).toEqual(["aftersales@gunda-power.test", "service.manager@gunda-power.test"])
  })

  test("Discard puts back the saved values", async ({ page }) => {
    await openAdmin(page, "settings")
    const vat = page.getByLabel("VAT rate")
    const cc = page.getByLabel("Copy to")
    const before = { vat: await vat.inputValue(), cc: await cc.inputValue() }
    await vat.fill("15")
    await cc.fill("accounts@gunda-power.test")
    await page.getByRole("button", { name: "Discard" }).click()
    await expect(vat).toHaveValue(before.vat)
    await expect(cc).toHaveValue(before.cc)
  })

  for (const [why, value] of [
    ["isn't a number", "eighteen"],
    ["is below 0", "-1"],
    ["is over 100", "118"],
    ["has more than 2 decimals", "18.125"],
  ]) {
    test(`a VAT rate that ${why} is refused, nothing saved`, async ({ page }) => {
      await expectRefused(page, "VAT rate", value)
    })
  }

  test("an after-sales copy that isn't an email is refused, nothing saved", async ({ page }) => {
    await expectRefused(page, "Copy to", "aftersales@gunda-power.test\nservice manager")
  })

  test("the same after-sales copy twice is saved once; the server refuses a repeat", async ({ page }) => {
    await openAdmin(page, "settings")
    const before = await api(page).get<Settings>("/settings")
    await page.getByLabel("Copy to").fill([...before.afterSalesEmailCc, before.afterSalesEmailCc[0]].join("\n"))
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden()
    expect((await api(page).get<Settings>("/settings")).afterSalesEmailCc).toEqual(before.afterSalesEmailCc)

    const res = await api(page).patch("/settings", { afterSalesEmailCc: [...before.afterSalesEmailCc, before.afterSalesEmailCc[0]] })
    expect(res.status()).toBe(400)
  })

  test("VAT on each product: only the company rate can be chosen for now", async ({ page }) => {
    await openAdmin(page, "settings")
    await page.getByLabel("VAT on each product").click()
    await expect(page.getByRole("option", { name: /The product's own rate/ })).toHaveAttribute("aria-disabled", "true")
    await page.keyboard.press("Escape")

    const res = await api(page).patch("/settings", { vatMethod: "perProduct" })
    expect(res.status()).toBe(400)
    expect((await api(page).get<Settings>("/settings")).vatMethod).toBe("flat")
  })
})
