import { test, expect } from "@playwright/test"

import { NEW_USER_PASSWORD, api, newPerson, type Branch, type Role, type User } from "../super-admin/helpers.ts"
import { ADMIN_ROLE, adminState, otherAdmin, roleNamed, userWithEmail } from "./helpers.ts"

test.use({ storageState: adminState })

interface Me {
  id: string
  roleId: string
  branch: { id: number }
}

const branchNamed = async (page: import("@playwright/test").Page, name: string) =>
  (await api(page).get<Branch[]>("/branches")).find((one) => one.name === name)!

// docs/use-cases.md, section 2, "Tests that it is refused": what even a System Administrator can't do. Each is tried
// on the API directly, so the server's own guard is tested, not only the screen; each checks nothing changed.
test.describe("System Administrator: refused", () => {
  test("passing a Super-Admin-only permission on to another role (NOT_GRANTABLE)", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
    for (const key of ["SETTINGS.EDIT", "SETTINGS.VIEW", "BRANCHES.CREATE"]) {
      const res = await api(page).patch(`/roles/${role.id}`, { permissions: [...role.permissions, key] })
      expect(res.status()).toBe(403)
      expect(await res.text()).toContain("NOT_GRANTABLE")
    }
    expect((await roleNamed(page, role.name)).permissions.sort()).toEqual([...role.permissions].sort())
  })

  test("a new role outside their own (OUTSIDE_BRANCH)", async ({ page }) => {
    const superAdmin = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    const res = await api(page).post("/roles", { name: "Sales Supervisor", description: "Refused", parentRoleId: superAdmin.id, permissions: [] })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("OUTSIDE_BRANCH")
  })

  test("changing their own role (OUTSIDE_BRANCH)", async ({ page }) => {
    const own = await roleNamed(page, ADMIN_ROLE)
    const res = await api(page).patch(`/roles/${own.id}`, { description: "Runs everything" })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("OUTSIDE_BRANCH")
  })

  test("moving a role under another (PARENT_CHANGE)", async ({ page }) => {
    const manager = await roleNamed(page, "Finance Manager")
    const role = await roleNamed(page, "Sales Team")
    const res = await api(page).patch(`/roles/${role.id}`, { parentRoleId: manager.id })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("PARENT_CHANGE")
    expect((await roleNamed(page, role.name)).parentRoleId).toBe(role.parentRoleId)
  })

  test("editing the other System Administrator (OUTSIDE_BRANCH)", async ({ page }) => {
    const other = await userWithEmail(page, otherAdmin.email)
    const res = await api(page).patch(`/users/${other.id}`, { name: `${other.name} Perera` })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("OUTSIDE_BRANCH")
    expect((await api(page).get<User>(`/users/${other.id}`)).name).toBe(other.name)
  })

  test("giving a user their own role (OUTSIDE_BRANCH) or the Super Admin role (SYSTEM_ROLE)", async ({ page }) => {
    const branch = await branchNamed(page, "Main Branch")
    const own = await roleNamed(page, ADMIN_ROLE)
    const superAdmin = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    const person = await newPerson(page)
    const body = { ...person, password: NEW_USER_PASSWORD, branchId: branch.id }

    const asOwn = await api(page).post("/users", { ...body, roleId: own.id })
    expect(asOwn.status()).toBe(403)
    expect(await asOwn.text()).toContain("OUTSIDE_BRANCH")
    const asSuperAdmin = await api(page).post("/users", { ...body, roleId: superAdmin.id })
    expect(asSuperAdmin.status()).toBe(409)
    expect(await asSuperAdmin.text()).toContain("SYSTEM_ROLE")
  })

  test("editing the Super Admin (SUPER_ADMIN_USER)", async ({ page }) => {
    const superAdminRole = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    const superAdmin = (await api(page).get<User[]>("/users")).find((one) => one.roleId === superAdminRole.id)!
    const res = await api(page).patch(`/users/${superAdmin.id}`, { name: "Someone Else" })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("SUPER_ADMIN_USER")
  })

  test("changing their own role or branch (OWN_ACCOUNT)", async ({ page }) => {
    const me = await api(page).get<Me>("/auth/me")
    const other = await branchNamed(page, "Polonnaruwa Branch")
    const sales = await roleNamed(page, "Sales Manager")
    for (const change of [{ branchId: other.id }, { roleId: sales.id }]) {
      const res = await api(page).patch(`/users/${me.id}`, change)
      expect(res.status()).toBe(403)
      expect(await res.text()).toContain("OWN_ACCOUNT")
    }
    const after = await api(page).get<Me>("/auth/me")
    expect(after.branch.id).toBe(me.branch.id)
    expect(after.roleId).toBe(me.roleId)

    await page.goto(`/admin/users/${me.id}/edit`)
    await expect(page.getByLabel("Role")).toBeDisabled()
    await expect(page.getByLabel("Branch")).toBeDisabled()
  })
})
