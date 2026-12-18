import { test, expect } from "@playwright/test"

import { api, expectToast, type Role } from "../super-admin/helpers.ts"
import { ADMIN_ROLE, adminState, roleNamed } from "./helpers.ts"

test.use({ storageState: adminState })

// AD-6 … AD-9, AD-14: the roles under the admin and their permissions.
test.describe("System Administrator: roles", () => {
  test("sees the roles with their permissions", async ({ page }) => {
    await page.goto("/admin?section=roles&q=Sales%20Manager")
    await expect(page.getByRole("row", { name: /^Sales Manager / })).toBeVisible()
    const sales = await roleNamed(page, "Sales Manager")
    expect(sales.permissions).toContain("QUOTATIONS.CREATE")
  })

  test("ticks and unticks a permission on the Sales Team", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
    expect(role.permissions).not.toContain("USERS.VIEW")
    await page.goto(`/admin/roles/${role.id}/edit`)
    await page.getByLabel("See users (admin screen)").check()
    await page.getByRole("button", { name: "Save permissions" }).click()
    await expectToast(page, `Saved changes for role "${role.name}"`)
    expect((await roleNamed(page, role.name)).permissions).toContain("USERS.VIEW")

    await page.reload()
    await page.getByLabel("See users (admin screen)").uncheck()
    await page.getByRole("button", { name: "Save permissions" }).click()
    await expectToast(page, `Saved changes for role "${role.name}"`)
    expect((await roleNamed(page, role.name)).permissions.sort()).toEqual([...role.permissions].sort())
  })

  test("Super-Admin-only permissions can't be ticked", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
    await page.goto(`/admin/roles/${role.id}/edit`)
    await expect(page.getByLabel(/Change company settings/)).toBeDisabled()
    await expect(page.getByLabel("See users (admin screen)")).toBeEnabled()
  })

  test("their own role and the roles beside or above it are read-only", async ({ page }) => {
    const own = await roleNamed(page, ADMIN_ROLE)
    expect((await api(page).get<(Role & { canManage: boolean })[]>("/roles")).find((one) => one.id === own.id)?.canManage).toBe(false)
    await page.goto(`/admin/roles/${own.id}/edit`)
    await expect(page.getByText("this one is read-only for you").first()).toBeVisible()
    await expect(page.getByRole("button", { name: "Save permissions" })).toHaveCount(0)
    await expect(page.getByRole("checkbox").first()).toBeDisabled()
  })

  test("checks a user's role when they can't see a button", async ({ page }) => {
    // The Sales team can't confirm a payment: their role doesn't have the key, the Finance team's does.
    expect((await roleNamed(page, "Sales Team")).permissions).not.toContain("QUOTATIONS.CONFIRM_PAYMENT")
    expect((await roleNamed(page, "Finance Team")).permissions).toContain("QUOTATIONS.CONFIRM_PAYMENT")
  })
})
