import { expect, type Page } from "@playwright/test"

import { NEW_USER_PASSWORD, api, newPerson, type Role, type User } from "../super-admin/helpers.ts"
import { accountOf, stateOf } from "../accounts.ts"

// The System Administrator tests: docs/use-cases.md, section 2 (AD-1 … AD-14 and "Tests that it is refused"), signed in
// as the first System Administrator of e2e/accounts.ts. They only add or change records; a deleted warehouse is restored.
export const adminState = stateOf("systemAdmin")
export const admin = accountOf("systemAdmin")
export const ADMIN_ROLE = admin.role
// The other System Administrator: beside the signed-in one, not under them.
export const otherAdmin = admin.people[1]

export interface Warehouse {
  id: number
  name: string
  separateVerifierAndIssuer: boolean
  isDeleted: boolean
}

const towns = ["Galle", "Matara", "Negombo", "Jaffna", "Anuradhapura", "Ratnapura", "Badulla", "Trincomalee",
  "Batticaloa", "Hambantota", "Kegalle", "Matale", "Polonnaruwa", "Puttalam", "Chilaw", "Gampaha", "Kalutara"]

// A warehouse name no warehouse has yet ("Galle Store"), deleted ones included.
export async function newWarehouseName(page: Page) {
  const taken = new Set((await api(page).get<Warehouse[]>("/warehouses?includeDeleted=true")).map((one) => one.name.toLowerCase()))
  for (let n = 1; ; n++) {
    const found = towns.map((town) => (n === 1 ? `${town} Store` : `${town} Store ${n}`)).find((name) => !taken.has(name.toLowerCase()))
    if (found) return found
  }
}

export const roleNamed = async (page: Page, name: string) => (await api(page).get<Role[]>("/roles")).find((one) => one.name === name)!
export const userWithEmail = async (page: Page, email: string) =>
  (await api(page).get<(User & { canManage: boolean })[]>("/users")).find((one) => one.email === email)!

// A new member of the Sales Team (a role under the admin), made through the API for a test about something else.
// The tests make no roles: a role can't be deleted, so each would stay in the company's list.
export async function createManagedUser(page: Page, branchId: number) {
  const role = await roleNamed(page, "Sales Team")
  const person = await newPerson(page)
  const res = await api(page).post("/users", { ...person, password: NEW_USER_PASSWORD, roleId: role.id, branchId })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()) as User
}
