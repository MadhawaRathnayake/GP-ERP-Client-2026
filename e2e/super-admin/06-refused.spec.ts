import { test, expect } from "@playwright/test"

import { BRANCH_A, BRANCH_B, api, createUser, ensureBranch, superAdminState, type Role, type User } from "./helpers.ts"

test.use({ storageState: superAdminState })

interface Me {
  id: string
  roleId: string
  branch: { id: number }
}

// What even the Super Admin can't do (docs/use-cases.md, section 1, "Tests that it is refused"). Each is tried on the
// API directly, so the server's own guard is tested, not only the screen.
test.describe("Super Admin: refused", () => {
  test("no user can be given the Super Admin role (SYSTEM_ROLE)", async ({ page }) => {
    const superAdmin = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    const branch = await ensureBranch(page, BRANCH_A)
    const res = await api(page).post("/users", {
      name: "Ruwani Seneviratne",
      email: "ruwani.seneviratne@gunda-power.test",
      password: "Welcome@2026",
      roleId: superAdmin.id,
      branchId: branch.id,
    })
    expect(res.status()).toBe(409)
    expect(await res.text()).toContain("SYSTEM_ROLE")
  })

  test("an existing user can't be moved to the Super Admin role (SYSTEM_ROLE)", async ({ page }) => {
    const superAdmin = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    const user = await createUser(page, BRANCH_A)
    const res = await api(page).patch(`/users/${user.id}`, { roleId: superAdmin.id })
    expect(res.status()).toBe(409)
    expect(await res.text()).toContain("SYSTEM_ROLE")
    expect((await api(page).get<User>(`/users/${user.id}`)).roleId).toBe(user.roleId)
  })

  test("the Super Admin role can't be changed (SYSTEM_ROLE)", async ({ page }) => {
    const superAdmin = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    const res = await api(page).patch(`/roles/${superAdmin.id}`, { description: "Owner of the company" })
    expect(res.status()).toBe(409)
    expect(await res.text()).toContain("SYSTEM_ROLE")
  })

  test("the Super Admin can't change their own branch (OWN_ACCOUNT)", async ({ page }) => {
    const me = await api(page).get<Me>("/auth/me")
    const a = await ensureBranch(page, BRANCH_A)
    const b = await ensureBranch(page, BRANCH_B)
    const other = me.branch.id === a.id ? b : a
    const res = await api(page).patch(`/users/${me.id}`, { branchId: other.id })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("OWN_ACCOUNT")
    expect((await api(page).get<Me>("/auth/me")).branch.id).toBe(me.branch.id)
  })

  test("on their own profile, role, branch and status are locked", async ({ page }) => {
    const me = await api(page).get<Me>("/auth/me")
    await page.goto(`/admin/users/${me.id}/edit`)
    await expect(page.getByLabel("Role")).toBeDisabled()
    await expect(page.getByLabel("Branch")).toBeDisabled()
    await expect(page.getByLabel("Status")).toBeDisabled()
    await expect(page.getByLabel("Full name")).toBeEnabled()
  })
})
