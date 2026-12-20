import { test, expect, type Page } from "@playwright/test"
import {
  BRANCH_A,
  BRANCH_B,
  NEW_USER_PASSWORD,
  api,
  canSignIn,
  choose,
  expectToast,
  newPerson,
  openAdmin,
  type Branch,
  type User,
} from "../super-admin/helpers.ts"
import { accountOf } from "../accounts.ts"
import { adminState, createManagedUser, otherAdmin, roleNamed, userWithEmail } from "./helpers.ts"

test.use({ storageState: adminState })

const branchNamed = async (page: Page, name: string) =>
  (await api(page).get<Branch[]>("/branches")).find((one) => one.name === name)!

// AD-1 … AD-5: the users of the roles under the admin.
test.describe("System Administrator: users", () => {
  test("sees every user, and may change only those in the roles under them", async ({ page }) => {
    const salesManager = accountOf("salesManager").people[0]
    await page.goto(`/admin?section=users&q=${encodeURIComponent(salesManager.name)}`)
    await expect(page.getByRole("row", { name: new RegExp(`^${salesManager.name} `) })).toBeVisible()
    expect((await userWithEmail(page, salesManager.email)).canManage).toBe(true)
    expect((await userWithEmail(page, accountOf("salesMember").people[0].email)).canManage).toBe(true)
    expect((await userWithEmail(page, otherAdmin.email)).canManage).toBe(false)
  })
  test("creates a user in a role under them", async ({ page }) => {
    const role = await roleNamed(page, "Sales Team")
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
    const user = await userWithEmail(page, email)
    expect(user.roleId).toBe(role.id)
    expect(await canSignIn(email, NEW_USER_PASSWORD)).toBe(true)
  })
  test("the new user form offers only the roles under them", async ({ page }) => {
    await openAdmin(page, "users")
    await page.getByRole("button", { name: "New user" }).click()
    await page.getByRole("dialog").getByLabel("Role").click()
    await expect(page.getByRole("option", { name: "Sales Manager", exact: true })).toBeVisible()
    await expect(page.getByRole("option", { name: "System Administrator", exact: true })).toHaveCount(0)
    await expect(page.getByRole("option", { name: "Super Admin", exact: true })).toHaveCount(0)
  })
  test("changes a user's role and resets their password", async ({ page }) => {
    const user = await createManagedUser(page, (await branchNamed(page, BRANCH_A)).id)
    const other = await roleNamed(page, "Warehouse Team")
    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Role", other.name)
    await page.getByLabel("New password").fill("Kandy@Rain2026")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${user.name}`)
    expect((await api(page).get<User>(`/users/${user.id}`)).roleId).toBe(other.id)
    expect(await canSignIn(user.email, "Kandy@Rain2026")).toBe(true)
    expect(await canSignIn(user.email, NEW_USER_PASSWORD)).toBe(false)
  })
  test("moves a user to another branch", async ({ page }) => {
    const user = await createManagedUser(page, (await branchNamed(page, BRANCH_A)).id)
    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Branch", BRANCH_B)
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${user.name}`)
    expect((await api(page).get<User>(`/users/${user.id}`)).branchId).toBe((await branchNamed(page, BRANCH_B)).id)
  })
  test("deactivates a user who left, then reactivates them", async ({ page }) => {
    const user = await createManagedUser(page, (await branchNamed(page, BRANCH_A)).id)
    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Status", "inactive")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${user.name}`)
    expect(await canSignIn(user.email, NEW_USER_PASSWORD)).toBe(false)
    await page.goto(`/admin/users/${user.id}/edit`)
    await choose(page, "Status", "active")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expectToast(page, `Saved changes for ${user.name}`)
    expect(await canSignIn(user.email, NEW_USER_PASSWORD)).toBe(true)
  })
  test("the other System Administrator is read-only on the edit page", async ({ page }) => {
    const other = await userWithEmail(page, otherAdmin.email)
    await page.goto(`/admin/users/${other.id}/edit`)
    await expect(page.getByText("this user is read-only for you")).toBeVisible()
    await expect(page.getByLabel("Full name")).toBeDisabled()
  })
})
