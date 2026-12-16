import { test, expect, type Page } from "@playwright/test"

import { BRANCH_A, api, createRole, createUser, ensureBranch, expectToast, openAdmin, superAdminState, newPerson, type User } from "./helpers.ts"

test.use({ storageState: superAdminState })

interface Dropdown {
  code: string
  label: string
  source: "users" | "roles"
  userIds: string[]
  roleIds: string[]
}

const dropdownCard = (page: Page, label: string) =>
  page.locator("form").filter({ has: page.getByRole("heading", { name: label, exact: true }) })

// Puts a dropdown back as a test found it, so the people picked by the set-up stay picked.
async function putBack(page: Page, dropdown: Dropdown) {
  const res = await api(page).patch(`/dropdowns/${dropdown.code}`, {
    source: dropdown.source,
    ...(dropdown.source === "users" ? { userIds: dropdown.userIds } : { roleIds: dropdown.roleIds }),
  })
  expect(res.ok(), await res.text()).toBe(true)
}

// SA-7, SA-8, SA-9, SA-20, SA-21, SA-22: who each dropdown offers (sales managers, item verifiers and issuers,
// technicians). A test that changes a dropdown for its own sake puts it back as it was.
test.describe("Super Admin: dropdowns", () => {
  test("adds a person to every dropdown", async ({ page }) => {
    const role = await createRole(page)
    const branch = await ensureBranch(page, BRANCH_A)
    const { name, email } = await newPerson(page)
    const res = await api(page).post("/users", {
      name,
      email,
      password: "Welcome@2026",
      roleId: role.id,
      branchId: branch.id,
    })
    expect(res.ok()).toBe(true)
    const user = (await res.json()) as User

    const dropdowns = await api(page).get<Dropdown[]>("/dropdowns")
    expect(dropdowns.length).toBeGreaterThan(0)
    await openAdmin(page, "dropdowns")

    for (const dropdown of dropdowns) {
      const card = page.locator("form").filter({ has: page.getByRole("heading", { name: dropdown.label, exact: true }) })
      await card.getByRole("radio", { name: "Pick people" }).click()
      await card.getByLabel("Find a person").fill(name)
      await card.getByRole("button", { name: new RegExp(name) }).click()
      await card.getByRole("button", { name: "Save", exact: true }).click()
      await expectToast(page, `Saved the "${dropdown.label}" dropdown`)
    }

    for (const dropdown of await api(page).get<Dropdown[]>("/dropdowns")) {
      expect(dropdown.source, dropdown.label).toBe("users")
      expect(dropdown.userIds, dropdown.label).toContain(user.id)
    }
  })

  test("fills a dropdown by role, then goes back to picking people", async ({ page }) => {
    const user = await createUser(page, BRANCH_A)
    const [before] = await api(page).get<Dropdown[]>("/dropdowns")
    const roleName = (await api(page).get<{ id: string; name: string }[]>("/roles")).find((one) => one.id === user.roleId)!.name
    await openAdmin(page, "dropdowns")
    const card = dropdownCard(page, before.label)

    await card.getByRole("radio", { name: "Pick roles" }).click()
    await card.getByRole("button", { name: new RegExp(`^${roleName}`) }).click()
    await card.getByRole("button", { name: "Save", exact: true }).click()
    await expectToast(page, `Saved the "${before.label}" dropdown`)
    const byRole = (await api(page).get<Dropdown[]>("/dropdowns")).find((one) => one.code === before.code)!
    expect(byRole.source).toBe("roles")
    expect(byRole.roleIds).toContain(user.roleId)
    await expect(card.getByText(new RegExp(user.name))).toBeVisible()

    await putBack(page, before)
  })

  test("takes a person off a dropdown; Discard puts back unsaved picks", async ({ page }) => {
    const user = await createUser(page, BRANCH_A)
    const [before] = await api(page).get<Dropdown[]>("/dropdowns")
    const withUser = await api(page).patch(`/dropdowns/${before.code}`, {
      source: "users",
      userIds: [...(before.source === "users" ? before.userIds : []), user.id],
    })
    expect(withUser.ok()).toBe(true)

    await openAdmin(page, "dropdowns")
    const card = dropdownCard(page, before.label)
    await card.getByLabel("Find a person").fill(user.name)
    const chip = card.getByRole("button", { name: new RegExp(user.name) })
    await chip.click()
    await card.getByRole("button", { name: "Discard" }).click()
    await expect(chip).toHaveAttribute("aria-pressed", "true")

    await chip.click()
    await card.getByRole("button", { name: "Save", exact: true }).click()
    await expectToast(page, `Saved the "${before.label}" dropdown`)
    const after = (await api(page).get<Dropdown[]>("/dropdowns")).find((one) => one.code === before.code)!
    expect(after.userIds).not.toContain(user.id)

    await putBack(page, before)
  })

  test("a deactivated user can't be put in a dropdown", async ({ page }) => {
    const user = await createUser(page, BRANCH_A)
    expect((await api(page).patch(`/users/${user.id}`, { isDeleted: true })).ok()).toBe(true)
    const [dropdown] = await api(page).get<Dropdown[]>("/dropdowns")
    const res = await api(page).patch(`/dropdowns/${dropdown.code}`, { source: "users", userIds: [user.id] })
    expect(res.status()).toBe(400)
    const after = (await api(page).get<Dropdown[]>("/dropdowns")).find((one) => one.code === dropdown.code)!
    expect(after).toEqual(dropdown)
  })
})
