import { expect, request, type Page } from "@playwright/test"

// The Super Admin tests: docs/use-cases.md, section 1 (SA-1 … SA-14). They run against the test database only, and
// only add or change records; nothing is deleted.
export const superAdminState = "e2e/.auth/superAdmin.json"

// The branches every later step uses (docs/use-cases.md, "Shared test set-up"), made once and reused by every run.
export const BRANCH_A = "Kandy Branch"
export const BRANCH_B = "Kurunegala Branch"

// Real-looking names for what a test makes, so the data left after a run reads like the company's own. Each run takes
// the first one not used yet; once a list is used up, a number is added ("Galle Branch 2").
const towns = ["Galle", "Matara", "Negombo", "Jaffna", "Anuradhapura", "Ratnapura", "Badulla", "Trincomalee",
  "Batticaloa", "Hambantota", "Kegalle", "Matale", "Nuwara Eliya", "Polonnaruwa", "Puttalam", "Chilaw", "Gampaha",
  "Kalutara", "Ampara", "Vavuniya", "Embilipitiya", "Dambulla", "Avissawella", "Horana", "Panadura"]
const jobTitles = ["Showroom Cashier", "Credit Controller", "Service Coordinator", "Accounts Clerk",
  "Marketing Executive", "Stores Assistant", "Installation Supervisor", "Customer Care Officer", "Logistics Officer",
  "Internal Auditor", "Dealer Relations Officer", "Site Engineer", "Purchasing Assistant", "Delivery Coordinator"]
const firstNames = ["Nuwan", "Kavindi", "Sahan", "Dulani", "Isuru", "Madhavi", "Chamara", "Nethmi", "Ravindu",
  "Upeksha", "Gihan", "Hiruni", "Prasad", "Sewwandi", "Yasith", "Dilini", "Mahesh", "Tharushi", "Kalana", "Piumi"]
const surnames = ["Wijeratne", "Ranasinghe", "Kodikara", "Abeywickrama", "Munasinghe", "Ariyaratne", "Seneviratne",
  "Jayasuriya", "Dharmasena", "Wanigasekara", "Atapattu", "Gamage", "Hewage", "Premadasa", "Illangakoon"]
const people = surnames.flatMap((surname) => firstNames.map((first) => `${first} ${surname}`))

function firstUnused(candidates: string[], taken: string[]) {
  const used = new Set(taken.map((name) => name.toLowerCase()))
  for (let n = 1; ; n++) {
    const found = candidates.map((name) => (n === 1 ? name : `${name} ${n}`)).find((name) => !used.has(name.toLowerCase()))
    if (found) return found
  }
}

// A branch name no branch has yet ("Galle Branch").
export async function newBranchName(page: Page) {
  const taken = (await api(page).get<Branch[]>("/branches?includeDeleted=true")).map((one) => one.name)
  return firstUnused(towns.map((town) => `${town} Branch`), taken)
}

// A job title no role has yet ("Credit Controller").
export async function newRoleName(page: Page) {
  return firstUnused(jobTitles, (await api(page).get<Role[]>("/roles")).map((one) => one.name))
}

// A person no user is named yet, with their work email: the user form allows letters only, so never a number.
export async function newPerson(page: Page) {
  const users = await api(page).get<User[]>("/users?includeDeleted=true")
  const taken = users.map((one) => one.name)
  const name = people.find((one) => !taken.includes(one))
  if (!name) throw new Error("Every name in the e2e people list is used: add more first names or surnames")
  return { name, email: `${name.toLowerCase().replace(" ", ".")}@gunda-power.test` }
}

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3001/api/v1"

// Calls the API with the signed-in user's session cookie, to check what the server saved or refuses.
export function api(page: Page) {
  const request = page.request
  return {
    get: async <T>(path: string) => {
      const res = await request.get(`${apiUrl}${path}`)
      expect(res.ok(), `GET ${path}: ${res.status()}`).toBe(true)
      return (await res.json()) as T
    },
    post: (path: string, data: unknown) => request.post(`${apiUrl}${path}`, { data }),
    patch: (path: string, data: unknown) => request.patch(`${apiUrl}${path}`, { data }),
    delete: (path: string) => request.delete(`${apiUrl}${path}`),
  }
}

export interface Branch {
  id: number
  code: string
  name: string
  isDeleted: boolean
}

export interface Role {
  id: string
  name: string
  isSystem: boolean
  parentRoleId: string | null
  permissions: string[]
}

export interface User {
  id: string
  name: string
  email: string
  roleId: string
  branchId: number
  isDeleted: boolean
}

export const NEW_USER_PASSWORD = "Welcome@2026"

// Makes a user with a new role in the given branch through the API, for a test about something else. Returns it.
export async function createUser(page: Page, branchName: string) {
  const role = await createRole(page)
  const branch = await ensureBranch(page, branchName)
  const person = await newPerson(page)
  const res = await api(page).post("/users", { ...person, password: NEW_USER_PASSWORD, roleId: role.id, branchId: branch.id })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()) as User
}

// Whether the email and password sign in, tried in a fresh session so the Super Admin's own stays signed in.
export async function canSignIn(email: string, password: string) {
  const session = await request.newContext()
  const res = await session.post(`${apiUrl}/auth/login`, { data: { email, password } })
  await session.dispose()
  return res.ok()
}

export async function openAdmin(page: Page, section: string) {
  await page.goto(`/admin?section=${section}`)
  await expect(page.getByRole("heading", { name: "Admin", level: 1 })).toBeVisible()
}

// Picks an option in a labelled shadcn Select. Branch options start with their code ("02 Kandy Branch").
export async function choose(page: Page, label: string, option: string) {
  const escaped = option.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  await page.getByLabel(label).click()
  await page.getByRole("option", { name: new RegExp(`^(\\d+ )?${escaped}$`) }).click()
}

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible()
}

// Makes a branch through the Admin screen unless one with that name already exists. Returns it.
export async function ensureBranch(page: Page, name: string) {
  const existing = (await api(page).get<Branch[]>("/branches?includeDeleted=true")).find((branch) => branch.name === name)
  if (existing) return existing
  await openAdmin(page, "branches")
  await page.getByRole("button", { name: "New branch" }).click()
  await page.getByRole("dialog").getByLabel("Name").fill(name)
  await page.getByRole("dialog").getByRole("button", { name: "Create branch" }).click()
  await expectToast(page, new RegExp(`Created branch \\d+ ${name}`))
  const created = (await api(page).get<Branch[]>("/branches")).find((branch) => branch.name === name)
  expect(created).toBeDefined()
  return created!
}

// Makes a role under the Super Admin through the Admin screen. Returns it.
export async function createRole(page: Page, name?: string) {
  name ??= await newRoleName(page)
  await openAdmin(page, "roles")
  await page.getByRole("button", { name: "New role" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Role name").fill(name)
  await dialog.getByLabel("Description").fill(`${name}, Gunda Power`)
  await choose(page, "Managed by", "Super Admin")
  await dialog.getByRole("button", { name: "Create role" }).click()
  await expectToast(page, `Created role "${name}"`)
  const role = (await api(page).get<Role[]>("/roles")).find((one) => one.name === name)
  expect(role).toBeDefined()
  return role!
}
