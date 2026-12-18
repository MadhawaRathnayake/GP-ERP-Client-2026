import { test, expect } from "@playwright/test"

import {
  BRANCH_A,
  BRANCH_B,
  NEW_USER_PASSWORD,
  api,
  canSignIn,
  choose,
  createUser,
  ensureBranch,
  expectToast,
  openAdmin,
  superAdminState,
  newPerson,
  roleNamed,
  type Role,
  type User,
} from "./helpers.ts"
import { accountOf, accounts } from "../accounts.ts"

test.use({ storageState: superAdminState })

// SA-11 … SA-14, SA-23 … SA-29: the top of the role tree, and the first users.
test.describe("Super Admin: roles and users", () => {
  test("the company's roles sit in their tree", async ({ page }) => {
    const roles = await api(page).get<Role[]>("/roles")
    const superAdmin = roles.find((one) => one.isSystem)!
    for (const account of accounts) {
      const role = roles.find((one) => one.name === account.role)
      const parentKey = account.parent
      const parent = parentKey === "superAdmin" ? superAdmin : roles.find((one) => one.name === accountOf(parentKey).role)
      expect(role?.parentRoleId, account.role).toBe(parent?.id)
    }
  })

  test("gives the Director a Super-Admin-only permission, then takes it back", async ({ page }) => {
    const director = await roleNamed(page, "Director")
    expect(director.permissions).not.toContain("SETTINGS.EDIT")
    await page.goto(`/admin/roles/${director.id}/edit`)
    await page.getByLabel(/Change company settings/).check()
    await page.getByRole("button", { name: "Save permissions" }).click()
    await expectToast(page, `Saved changes for role "Director"`)
    expect((await roleNamed(page, "Director")).permissions.sort()).toEqual([...director.permissions, "SETTINGS.EDIT"].sort())

    await page.reload()
    await page.getByLabel(/Change company settings/).uncheck()
    await page.getByRole("button", { name: "Save permissions" }).click()
    await expectToast(page, `Saved changes for role "Director"`)
    expect((await roleNamed(page, "Director")).permissions.sort()).toEqual([...director.permissions].sort())
  })

  test("creates a user with a role and a branch", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
    await ensureBranch(page, BRANCH_A)
    const { name, email } = await newPerson(page)

    await openAdmin(page, "users")
    await page.getByRole("button", { name: "New user" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Full name").fill(name)
    await dialog.getByLabel("Email").fill(email)
    await dialog.getByLabel("Password").fill(NEW_USER_PASSWORD)
    await choose(page, "Role", role.name)
    await choose(page, "Branch", BRANCH_A)
    await dialog.getByRole("button", { name: "Create profile" }).click()
    await expectToast(page, `Created user ${name}`)

    const user = (await api(page).get<User[]>("/users")).find((one) => one.email === email)
    expect(user?.roleId).toBe(role.id)
  })

  test("moves a user to another branch", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
    const a = await ensureBranch(page, BRANCH_A)
    const b = await ensureBranch(page, BRANCH_B)
    const { name, email } = await newPerson(page)
    const res = await api(page).post("/users", {
      name,
      email,
      password: NEW_USER_PASSWORD,
      roleId: role.id,
      branchId: a.id,
    })
    expect(res.ok()).toBe(true)
    const user = (await res.json()) as User

    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Branch", BRANCH_B)
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${name}`)
    expect((await api(page).get<User>(`/users/${user.id}`)).branchId).toBe(b.id)
  })

  test("the Super Admin role is read-only and isn't offered for new users", async ({ page }) => {
    const superAdmin = (await api(page).get<Role[]>("/roles")).find((one) => one.isSystem)!
    await page.goto(`/admin/roles/${superAdmin.id}/edit`)
    await expect(page.getByText("This is the Super Admin role: it has every permission").first()).toBeVisible()
    await expect(page.getByRole("button", { name: "Save permissions" })).toHaveCount(0)
    await expect(page.getByRole("checkbox").first()).toBeDisabled()

    await openAdmin(page, "users")
    await page.getByRole("button", { name: "New user" }).click()
    await page.getByLabel("Role").click()
    await expect(page.getByRole("option", { name: "Super Admin", exact: true })).toHaveCount(0)
  })

  test("renames a role, then puts its name back", async ({ page }) => {
    const role = await roleNamed(page, "Finance Team")
    const renamed = "Finance and Accounts Team"
    await page.goto(`/admin/roles/${role.id}/edit`)
    await page.getByLabel("Role name").fill(renamed)
    await page.getByRole("button", { name: "Save role" }).click()
    await expectToast(page, `Saved changes for role "${renamed}"`)
    expect((await api(page).get<Role[]>("/roles")).find((one) => one.id === role.id)?.name).toBe(renamed)

    const back = await api(page).patch(`/roles/${role.id}`, { name: role.name })
    expect(back.ok(), await back.text()).toBe(true)
  })

  test("moves a role under another managing role, then back", async ({ page }) => {
    const role = await roleNamed(page, "Technical Team")
    const director = await roleNamed(page, "Director")
    await page.goto(`/admin/roles/${role.id}/edit`)
    await choose(page, "Managed by", "Director")
    await page.getByRole("button", { name: "Save role" }).click()
    await expectToast(page, `Saved changes for role "${role.name}"`)
    expect((await roleNamed(page, role.name)).parentRoleId).toBe(director.id)

    // The Director can't now go under the role it manages, nor a role under itself.
    const res = await api(page).patch(`/roles/${director.id}`, { parentRoleId: role.id })
    expect(res.status()).toBe(403)
    expect(await res.text()).toContain("PARENT_CHANGE")
    const self = await api(page).patch(`/roles/${role.id}`, { parentRoleId: role.id })
    expect(self.status()).toBe(403)
    expect(await self.text()).toContain("PARENT_CHANGE")

    const back = await api(page).patch(`/roles/${role.id}`, { parentRoleId: role.parentRoleId })
    expect(back.ok(), await back.text()).toBe(true)
  })

  test("a role name that's taken is refused", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
    const res = await api(page).post("/roles", { name: role.name, description: "Duplicate", parentRoleId: role.parentRoleId, permissions: [] })
    expect(res.status()).toBe(409)
    expect((await api(page).get<Role[]>("/roles")).filter((one) => one.name === role.name)).toHaveLength(1)
  })

  test("changes a user's name and email and resets their password", async ({ page }) => {
    const user = await createUser(page, BRANCH_A)
    const { name, email } = await newPerson(page)
    await page.goto(`/admin/users/${user.id}/edit`)
    await page.getByLabel("Full name").fill(name)
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("New password").fill("Kandy@Sun2026")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${name}`)

    const saved = await api(page).get<User>(`/users/${user.id}`)
    expect(saved.name).toBe(name)
    expect(saved.email).toBe(email)
    expect(await canSignIn(email, "Kandy@Sun2026")).toBe(true)
    expect(await canSignIn(email, NEW_USER_PASSWORD)).toBe(false)
  })

  test("an email another user has is refused", async ({ page }) => {
    const first = await createUser(page, BRANCH_A)
    const second = await createUser(page, BRANCH_A)
    const res = await api(page).patch(`/users/${second.id}`, { email: first.email })
    expect(res.status()).toBe(409)
    expect((await api(page).get<User>(`/users/${second.id}`)).email).toBe(second.email)
  })

  test("deactivates a user who left, then reactivates them", async ({ page }) => {
    const user = await createUser(page, BRANCH_A)
    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Status", "inactive")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${user.name}`)

    expect((await api(page).get<User>(`/users/${user.id}`)).isDeleted).toBe(true)
    expect((await api(page).get<User[]>("/users")).some((one) => one.id === user.id)).toBe(false)
    expect(await canSignIn(user.email, NEW_USER_PASSWORD)).toBe(false)

    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Status", "active")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${user.name}`)
    expect(await canSignIn(user.email, NEW_USER_PASSWORD)).toBe(true)
  })

  test("changes their own name, then puts it back", async ({ page }) => {
    const me = await api(page).get<{ id: string; name: string }>("/auth/me")
    await page.goto(`/admin/users/${me.id}/edit`)
    await page.getByLabel("Full name").fill(`${me.name} Perera`)
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${me.name} Perera`)
    expect((await api(page).get<User>(`/users/${me.id}`)).name).toBe(`${me.name} Perera`)

    const back = await api(page).patch(`/users/${me.id}`, { name: me.name })
    expect(back.ok()).toBe(true)
  })
})
