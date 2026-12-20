import { test, expect, type Page } from "@playwright/test"
import {
  BRANCH_A,
  BRANCH_B,
  api,
  createUser,
  ensureBranch,
  expectToast,
  newBranchName,
  openAdmin,
  superAdminState,
  type Branch,
} from "./helpers.ts"

test.use({ storageState: superAdminState })

const allBranches = (page: Page) => api(page).get<Branch[]>("/branches?includeDeleted=true")

async function deleteBranch(page: Page, branch: Branch) {
  await openAdmin(page, "branches")
  await page.getByRole("button", { name: `Delete ${branch.name}` }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Delete branch" }).click()
}

// SA-4, SA-5, SA-6, SA-17, SA-18, SA-19. A deleted branch is only marked deleted, and each test that deletes one
// restores it, so nothing is lost.
test.describe("Super Admin: branches", () => {
  test("the Kandy and Kurunegala branches exist (made on the first run)", async ({ page }) => {
    const a = await ensureBranch(page, BRANCH_A)
    const b = await ensureBranch(page, BRANCH_B)
    expect(a.code).not.toBe(b.code)
    await openAdmin(page, "branches")
    await expect(page.getByRole("cell", { name: BRANCH_A, exact: true })).toBeVisible()
    await expect(page.getByRole("cell", { name: BRANCH_B, exact: true })).toBeVisible()
  })
  test("a new branch gets the next code never given, deleted branches included", async ({ page }) => {
    const before = await allBranches(page)
    const branch = await ensureBranch(page, await newBranchName(page))
    expect(branch.code).toMatch(/^\d{2,}$/)
    expect(Number(branch.code)).toBeGreaterThan(Math.max(...before.map((one) => Number(one.code))))
  })
  test("renaming keeps the code", async ({ page }) => {
    // The branch moves town: it keeps its code, so its documents keep their numbers.
    const branch = await ensureBranch(page, await newBranchName(page))
    const renamed = await newBranchName(page)
    await openAdmin(page, "branches")
    await page.getByRole("button", { name: `Rename ${branch.name}` }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Name").fill(renamed)
    await dialog.getByRole("button", { name: "Save" }).click()
    await expectToast(page, `Saved branch ${branch.code} ${renamed}`)
    const saved = (await allBranches(page)).find((one) => one.id === branch.id)
    expect(saved?.name).toBe(renamed)
    expect(saved?.code).toBe(branch.code)
  })
  test("a branch needs a name", async ({ page }) => {
    await openAdmin(page, "branches")
    await page.getByRole("button", { name: "New branch" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("button", { name: "Create branch" }).click()
    await expect(dialog.getByText("Name is required")).toBeVisible()
  })
  test("a name another branch has is refused, whatever its case", async ({ page }) => {
    const count = (await allBranches(page)).length
    await openAdmin(page, "branches")
    await page.getByRole("button", { name: "New branch" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Name").fill(BRANCH_A.toLowerCase())
    await dialog.getByRole("button", { name: "Create branch" }).click()
    await expectToast(page, /Could not create branch: .*already exists/)
    expect(await allBranches(page)).toHaveLength(count)
    // Renaming onto another branch's name is refused too.
    await page.keyboard.press("Escape")
    const b = await ensureBranch(page, BRANCH_B)
    const res = await api(page).patch(`/branches/${b.id}`, { name: BRANCH_A })
    expect(res.status()).toBe(409)
    expect((await allBranches(page)).find((one) => one.id === b.id)?.name).toBe(BRANCH_B)
  })
  test("deletes a branch nobody belongs to, then restores it", async ({ page }) => {
    const branch = await ensureBranch(page, await newBranchName(page))
    await deleteBranch(page, branch)
    await expectToast(page, "Deleted the branch")
    expect((await allBranches(page)).find((one) => one.id === branch.id)?.isDeleted).toBe(true)
    // While deleted: not offered on the user form, refused for a user, and its name can't be taken by a new branch.
    await openAdmin(page, "users")
    await page.getByRole("button", { name: "New user" }).click()
    await page.getByRole("dialog").getByLabel("Branch").click()
    await expect(page.getByRole("option", { name: new RegExp(`${branch.name}$`) })).toHaveCount(0)
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    const user = await createUser(page, BRANCH_A)
    const moved = await api(page).patch(`/users/${user.id}`, { branchId: branch.id })
    expect(moved.status()).toBe(400)
    const again = await api(page).post("/branches", { name: branch.name })
    expect(again.status()).toBe(409)
    expect(await again.text()).toContain("restore it instead")
    await openAdmin(page, "branches")
    await page.getByRole("row").filter({ hasText: branch.name }).getByRole("button", { name: "Restore" }).click()
    await expectToast(page, `Saved branch ${branch.code} ${branch.name}`)
    expect((await allBranches(page)).find((one) => one.id === branch.id)?.isDeleted).toBe(false)
  })
  test("a branch users belong to can't be deleted", async ({ page }) => {
    const branch = await ensureBranch(page, await newBranchName(page))
    await createUser(page, branch.name)
    await deleteBranch(page, branch)
    await expectToast(page, /Could not delete branch: .*belong to this branch/)
    expect((await allBranches(page)).find((one) => one.id === branch.id)?.isDeleted).toBe(false)
  })
})
