import { test, expect } from "@playwright/test"

import { api, expectToast, openAdmin, superAdminState } from "./helpers.ts"

test.use({ storageState: superAdminState })

interface ApprovalRule {
  screen: string
  label: string
  isRequired: boolean
}

// SA-10. The docs' test set-up has approval on for every screen that offers it, which every test leaves in place.
test.describe("Super Admin: approvals", () => {
  test("turns approval on for every screen", async ({ page }) => {
    const rules = await api(page).get<ApprovalRule[]>("/approvals/rules")
    expect(rules.length).toBeGreaterThan(0)
    await openAdmin(page, "approvals")

    for (const rule of rules) {
      await page.getByRole("radiogroup", { name: `${rule.label} approval` }).getByRole("radio", { name: "Needs approval" }).click()
    }
    const save = page.getByRole("button", { name: "Save changes" })
    if (await save.isVisible()) {
      await save.click()
      await expectToast(page, "Saved the approval settings")
    }

    for (const rule of await api(page).get<ApprovalRule[]>("/approvals/rules")) {
      expect(rule.isRequired, rule.label).toBe(true)
    }
  })

  test("Discard puts back the saved choice", async ({ page }) => {
    const [rule] = await api(page).get<ApprovalRule[]>("/approvals/rules")
    await openAdmin(page, "approvals")
    const group = page.getByRole("radiogroup", { name: `${rule.label} approval` })
    const other = rule.isRequired ? "Approved on save" : "Needs approval"
    await group.getByRole("radio", { name: other }).click()
    await page.getByRole("button", { name: "Discard" }).click()
    await expect(group.getByRole("radio", { name: other })).toHaveAttribute("aria-checked", "false")
  })

  test("turns approval off for a screen, then back on", async ({ page }) => {
    const [rule] = await api(page).get<ApprovalRule[]>("/approvals/rules")
    await openAdmin(page, "approvals")
    const group = page.getByRole("radiogroup", { name: `${rule.label} approval` })
    const save = page.getByRole("button", { name: "Save changes" })
    const isRequired = async () =>
      (await api(page).get<ApprovalRule[]>("/approvals/rules")).find((one) => one.screen === rule.screen)?.isRequired

    await group.getByRole("radio", { name: "Approved on save" }).click()
    await save.click()
    await expectToast(page, "Saved the approval settings")
    expect(await isRequired()).toBe(false)

    await group.getByRole("radio", { name: "Needs approval" }).click()
    await save.click()
    await expectToast(page, "Saved the approval settings")
    expect(await isRequired()).toBe(true)
  })
})
