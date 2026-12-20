import { test, expect } from "@playwright/test"
import { api, expectToast } from "../super-admin/helpers.ts"
import { procurementState } from "./helpers.ts"

test.use({ storageState: procurementState })

// SP-4 … SP-7, SP-X5.
test.describe("Procurement Team: suppliers", () => {
  test("creates a supplier, then corrects its phone", async ({ page }) => {
    // A new code each run, so every run makes a supplier of its own.
    const code = `AP-${String(Date.now()).slice(-6)}`
    const name = `Ceylon Power Traders ${code.slice(-4)}`
    await page.goto("/suppliers/create")
    await page.getByLabel("Name").fill(name)
    await page.getByLabel("Code").fill(code)
    await page.getByLabel("Phones").fill("+94812345678")
    await page.getByLabel("Email").fill("sales@example.com")
    await page.getByLabel("City").fill("Kandy")
    await page.getByLabel("Country").click()
    await page.getByRole("option", { name: "Sri Lanka" }).click()
    await page.getByRole("button", { name: "Create supplier", exact: true }).click()
    await expectToast(page, `Created supplier "${name}"`)
    await expect(page).toHaveURL(/\/suppliers\/SUP\d+$/)
    // No Delete for the Procurement Team (SUPPLIERS.DELETE is the manager's).
    await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(0)
    await page.goto(`${new URL(page.url()).pathname}/edit`)
    await page.getByLabel("Phones").fill("+94812345679")
    await page.getByRole("button", { name: "Save changes", exact: true }).first().click()
    await expectToast(page, `Saved supplier "${name}"`)
    const id = page.url().match(/SUP\d+/)![0]
    expect((await api(page).get<{ phones: string[] }>(`/suppliers/${id}`)).phones).toEqual(["+94812345679"])
  })
  test("refuses a supplier with a wrong email or phone", async ({ page }) => {
    const base = { code: `AP-X${String(Date.now()).slice(-6)}`, name: `Wrong Details ${String(Date.now()).slice(-6)}`, country: "LKA" }
    expect((await api(page).post("/suppliers", { ...base, phones: ["+94812345678"], email: "not-an-email" })).status()).toBe(400)
    expect((await api(page).post("/suppliers", { ...base, phones: ["081 234 5678"], email: null })).status()).toBe(400)
    const saved = await api(page).get<{ data: unknown[] }>(`/suppliers?q=${encodeURIComponent(base.name)}`)
    expect(saved.data).toHaveLength(0)
  })
})
