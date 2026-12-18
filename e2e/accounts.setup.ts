import { test as setup, expect, request, type APIRequestContext } from "@playwright/test"

import { accounts, directorApprovals, stateOf, type Account, type AccountKey } from "./accounts.ts"

// Step 2 of the chain (before the Super Admin tests): as the Super Admin, makes the company's branches, warehouses,
// roles and people of docs/use-cases.md ("The users"), then signs every role in and saves their session for the steps
// after. Safe to run again: whatever already exists is kept; a role only gains the permissions it's missing, never
// loses one.

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3001/api/v1"
// Main Branch comes from the server; everyone works there. The twins work at Polonnaruwa.
const MAIN_BRANCH = "Main Branch"
const TWIN_BRANCH = "Polonnaruwa Branch"
const SECONDARY_BRANCHES = [TWIN_BRANCH, "Kandy Branch", "Kurunegala Branch"]
// Main and Replacement come from the server.
const WAREHOUSES = [{ name: "Polonnaruwa", separateVerifierAndIssuer: false }]

interface Named {
  id: string | number
  name: string
}
interface Role extends Named {
  id: string
  isSystem: boolean
  permissions: string[]
}
interface User extends Named {
  id: string
  email: string
}
interface Permission {
  key: string
  screenCode: string
  permissionCode: string
  superAdminOnly: boolean
}
interface Dropdown {
  code: string
  source: "users" | "roles"
  userIds: string[]
  roleIds: string[]
}
interface ApprovalRule {
  screen: string
  isRequired: boolean
}

async function call<T>(api: APIRequestContext, method: "get" | "post" | "patch", path: string, data?: unknown) {
  const res = await api[method](`${apiUrl}${path}`, data === undefined ? undefined : { data })
  expect(res.ok(), `${method.toUpperCase()} ${path}: ${res.status()} ${await res.text()}`).toBe(true)
  return (await res.json()) as T
}

// One named record, made if it isn't there yet.
async function ensure<T extends Named>(api: APIRequestContext, path: string, name: string, body: object) {
  const existing = (await call<T[]>(api, "get", path)).find((one) => one.name === name)
  return existing ?? call<T>(api, "post", path, body)
}

function permissionsOf(account: Account, all: Permission[]) {
  if (account.permissions === "all") return all.map((p) => p.key)
  if (account.permissions === "director") {
    return all.filter((p) => p.permissionCode === "VIEW").map((p) => p.key).concat(directorApprovals)
  }
  return account.permissions
}

setup("make the branches, warehouses, roles and people", async () => {
  const superAdmin = await request.newContext({ storageState: stateOf("superAdmin") })

  for (const name of SECONDARY_BRANCHES) await ensure<Named>(superAdmin, "/branches", name, { name })
  const branches = await call<Named[]>(superAdmin, "get", "/branches")
  const mainBranch = branches.find((one) => one.name === MAIN_BRANCH)!
  const twinBranch = branches.find((one) => one.name === TWIN_BRANCH)!
  for (const warehouse of WAREHOUSES) await ensure<Named>(superAdmin, "/warehouses", warehouse.name, warehouse)

  // Roles, parents first.
  const all = await call<Permission[]>(superAdmin, "get", "/permissions")
  const known = new Set(all.map((p) => p.key))
  const roles = await call<Role[]>(superAdmin, "get", "/roles")
  const roleIds: Partial<Record<AccountKey | "superAdmin", string>> = { superAdmin: roles.find((r) => r.isSystem)!.id }
  for (const account of accounts) {
    const wanted = permissionsOf(account, all)
    const unknown = wanted.filter((key) => !known.has(key))
    expect(unknown, `${account.role}: keys the server doesn't have`).toEqual([])
    let existing = roles.find((r) => r.name === account.role)
    const former = account.formerly && roles.find((r) => r.name === account.formerly)
    if (!existing && former) {
      existing = await call<Role>(superAdmin, "patch", `/roles/${former.id}`, { name: account.role, description: `${account.role}, Gunda Power` })
    }
    if (!existing) {
      const created = await call<Role>(superAdmin, "post", "/roles", {
        name: account.role,
        description: `${account.role}, Gunda Power`,
        parentRoleId: roleIds[account.parent],
        permissions: wanted,
      })
      roleIds[account.key] = created.id
    } else {
      roleIds[account.key] = existing.id
      const missing = wanted.filter((key) => !existing.permissions.includes(key))
      if (missing.length) {
        await call(superAdmin, "patch", `/roles/${existing.id}`, { permissions: [...existing.permissions, ...missing] })
      }
    }
  }

  // Users: everyone at Main Branch, and each role's twin at Polonnaruwa.
  const users = await call<User[]>(superAdmin, "get", "/users")
  const userIds = new Map<string, string>()
  for (const account of accounts) {
    const placed = [...account.people.map((one) => [mainBranch, one] as const), [twinBranch, account.twin] as const]
    for (const [branch, { email, name }] of placed) {
      const existing = users.find((u) => u.email === email)
      const user =
        existing ??
        (await call<User>(superAdmin, "post", "/users", {
          name,
          email,
          password: account.password,
          roleId: roleIds[account.key],
          branchId: branch.id,
        }))
      userIds.set(email, user.id)
    }
  }

  // Dropdowns: adds the test users to the ones they're picked in, keeping everyone already there.
  for (const dropdown of await call<Dropdown[]>(superAdmin, "get", "/dropdowns")) {
    const ours = accounts
      .filter((a) => a.dropdowns?.includes(dropdown.code as never))
      .flatMap((a) => [...a.people, a.twin].map((one) => userIds.get(one.email)!))
    const picked = dropdown.source === "users" ? dropdown.userIds : []
    const next = [...new Set([...picked, ...ours])]
    if (dropdown.source !== "users" || next.length !== picked.length) {
      await call(superAdmin, "patch", `/dropdowns/${dropdown.code}`, { source: "users", userIds: next })
    }
  }

  // Approvals on for every screen that offers it.
  for (const rule of await call<ApprovalRule[]>(superAdmin, "get", "/approvals/rules")) {
    if (!rule.isRequired) await call(superAdmin, "patch", `/approvals/rules/${rule.screen}`, { isRequired: true })
  }

  await superAdmin.dispose()

  // Sign each role's first person and its twin in, and save their sessions.
  for (const account of accounts) {
    for (const branch of ["A", "B"] as const) {
      const email = branch === "A" ? account.people[0].email : account.twin.email
      const session = await request.newContext()
      await call(session, "post", "/auth/login", { email, password: account.password })
      await session.storageState({ path: stateOf(account.key, branch) })
      await session.dispose()
    }
  }
})
