import { test, expect } from "@playwright/test"

import { api, ensureBranch, expectToast, newBranchName, openAdmin, type Branch } from "../super-admin/helpers.ts"
import { adminState } from "./helpers.ts"

test.use({ storageState: adminState })

interface Dropdown {
  code: string
  source: "users" | "roles"
  userIds: string[]
  roleIds: string[]
}

// AD-13: the System Administrator runs the company set-up with the Super Admin. Each test puts back what it changed.
test.describe("System Administrator: company set-up", () => {
  test("changes the after-sales email copies, then puts them back", async ({ page }) => {
    const before = await api(page).get<{ afterSalesEmailCc: string[] }>("/settings")
    await openAdmin(page, "settings")
    const added = [...before.afterSalesEmailCc, "service.desk@gunda-power.test"]
    await page.getByLabel("Copy to").fill(added.join("\n"))
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden()
    expect((await api(page).get<{ afterSalesEmailCc: string[] }>("/settings")).afterSalesEmailCc).toEqual(added)

    const back = await api(page).patch("/settings", { afterSalesEmailCc: before.afterSalesEmailCc })
    expect(back.ok(), await back.text()).toBe(true)
  })

  test("dropdowns and approvals can be changed", async ({ page }) => {
    await openAdmin(page, "dropdowns")
    await expect(page.locator("fieldset").first()).not.toHaveAttribute("disabled", "")
    await openAdmin(page, "approvals")
    await expect(page.locator("fieldset").first()).not.toHaveAttribute("disabled", "")

    // Saved as it is, so nothing changes: the server accepts it from the System Administrator.
    const [dropdown] = await api(page).get<Dropdown[]>("/dropdowns")
    const same = dropdown.source === "users" ? { source: "users", userIds: dropdown.userIds } : { source: "roles", roleIds: dropdown.roleIds }
    expect((await api(page).patch(`/dropdowns/${dropdown.code}`, same)).ok()).toBe(true)
    const [rule] = await api(page).get<{ screen: string; isRequired: boolean }[]>("/approvals/rules")
    expect((await api(page).patch(`/approvals/rules/${rule.screen}`, { isRequired: rule.isRequired })).ok()).toBe(true)
  })

  test("creates a branch and renames it", async ({ page }) => {
    const branch = await ensureBranch(page, await newBranchName(page))
    const renamed = await newBranchName(page)
    await openAdmin(page, "branches")
    await page.getByRole("button", { name: `Rename ${branch.name}` }).click()
    await page.getByRole("dialog").getByLabel("Name").fill(renamed)
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click()
    await expectToast(page, new RegExp(renamed))
    expect((await api(page).get<Branch[]>("/branches")).find((one) => one.id === branch.id)?.name).toBe(renamed)
  })
})
