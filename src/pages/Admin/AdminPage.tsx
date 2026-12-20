import { createColumnHelper } from "@tanstack/react-table"
import { PencilIcon, PlusIcon } from "lucide-react"
import { useCallback, useMemo, type ComponentProps } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { useCan, useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { SearchInput } from "@/components/SearchInput"
import { StatusPill } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { ProductSyncCard } from "@/pages/ProductSync/ProductSyncCard"
import { useBranches, useRoles, useUsers, useWarehouses } from "./api"
import { ApprovalsCard } from "./ApprovalsCard"
import { BranchDialog, BranchesCard } from "./BranchesCard"
import { CreateRoleDialog } from "./CreateRoleDialog"
import { CreateProfileDialog } from "./CreateProfileDialog"
import { DropdownsCard } from "./DropdownsCard"
import { SettingsCard } from "./SettingsCard"
import { WarehouseDialog, WarehousesCard } from "./WarehousesCard"
import type { Role, User } from "./types"

// "PRODUCTS" → "Products"
const screenLabel = (screenCode: string) => screenCode.charAt(0) + screenCode.slice(1).toLowerCase()

const userColumnHelper = createColumnHelper<GridFeatures, User>()
const roleColumnHelper = createColumnHelper<GridFeatures, Role>()
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

// Each card shows only with its own VIEW permission. Every user and role is listed; Edit shows only on the ones the
// signed-in user manages (those below their own role), plus their own account.
export function AdminPage() {
  const can = useCan()
  const { data: me } = useMe()
  const format = useFormat()
  const canViewUsers = can("USERS.VIEW")
  const canViewRoles = can("ROLES.VIEW")
  const canViewBranches = can("BRANCHES.VIEW")
  const canViewWarehouses = can("WAREHOUSES.VIEW")
  const users = useUsers(canViewUsers)
  const roles = useRoles(canViewRoles)
  const branches = useBranches()
  const warehouses = useWarehouses()
  // Rebuilt only when the data they use changes, so the grids keep stable columns.
  const userColumns = useMemo(
    () =>
      userColumnHelper.columns([
        // Name and email in one column so a search matches either.
        userColumnHelper.accessor((user) => `${user.name} ${user.email}`, {
          id: "name",
          header: "Name",
          cell: ({ row }) => (
            <div>
              <div className="font-medium">{row.original.name}</div>
              <div className="text-muted-foreground">{row.original.email}</div>
            </div>
          ),
        }),
        userColumnHelper.accessor("roleName", { header: "Role" }),
        userColumnHelper.accessor("branchName", { header: "Branch" }),
        userColumnHelper.accessor((user) => (user.isDeleted ? "Inactive" : "Active"), {
          id: "status",
          header: "Status",
          cell: (info) => (
            <StatusPill tone={info.getValue() === "Active" ? "good" : "neutral"} dot>
              {info.getValue()}
            </StatusPill>
          ),
        }),
        userColumnHelper.accessor("createdAt", { header: "Created", cell: (info) => format.date(info.getValue()) }),
      ]),
    [format],
  )

  const roleColumns = useMemo(
    () =>
      roleColumnHelper.columns([
        roleColumnHelper.accessor("name", {
          header: "Role",
          cell: (info) => (
            <span className="font-medium">
              {info.getValue()}
              {info.row.original.isSystem && (
                <span className="ml-2">
                  <StatusPill tone="info">System</StatusPill>
                </span>
              )}
            </span>
          ),
        }),
        roleColumnHelper.accessor((role) => roles.data?.find((parent) => parent.id === role.parentRoleId)?.name ?? "—", {
          id: "managedBy",
          header: "Managed by",
        }),
        roleColumnHelper.accessor("description", {
          header: "Description",
          cell: (info) => <span className="whitespace-normal text-muted-foreground">{info.getValue() || "—"}</span>,
        }),
        // The screens the role reaches, e.g. "Dashboard, Products".
        roleColumnHelper.accessor(
          (role) => [...new Set(role.permissions.map((key) => screenLabel(key.split(".")[0])))].join(", "),
          {
            id: "screens",
            header: "Screens",
            cell: (info) => <span className="whitespace-normal">{info.getValue() || "—"}</span>,
          },
        ),
        roleColumnHelper.accessor((role) => role.permissions.length, { id: "permissions", header: "Permissions" }),
        roleColumnHelper.accessor((role) => users.data?.filter((user) => user.roleId === role.id).length ?? 0, {
          id: "users",
          header: "Users",
        }),
      ]),
    [users.data, roles.data],
  )
  // Only the sections the user may view, in this order; `?section=` picks one (the first by default). Only that section
  // renders, so the page draws one grid or form at a time.
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get("q")?.trim().toLowerCase() ?? ""
  // Filters kept in the URL; they narrow the loaded rows in the browser and the tab counts with them.
  const userBranch = searchParams.get("userBranch")
  const userRole = searchParams.get("userRole")
  const managedBy = searchParams.get("managedBy")
  const setFilters = (values: Record<string, string | null>) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        for (const [name, value] of Object.entries(values)) {
          if (value) next.set(name, value)
          else next.delete(name)
        }
        next.delete("users.page")
        next.delete("roles.page")
        return next
      },
      { replace: true },
    )
  const userFilter = useCallback(
    (user: User) => (!userBranch || String(user.branchId) === userBranch) && (!userRole || user.roleId === userRole),
    [userBranch, userRole],
  )

  const roleFilter = useCallback((role: Role) => !managedBy || role.parentRoleId === managedBy, [managedBy])

  const roleName = (id: string | null) => roles.data?.find((role) => role.id === id)?.name ?? ""

  // Counted on the same values as the grids' columns, so a tab's count matches the rows its grid shows.
  const matches = (values: (string | number)[]) => !search || values.join("\n").toLowerCase().includes(search)

  const userMatches = users.data?.filter((user) =>
    userFilter(user) &&
    matches([user.name, user.email, user.roleName, user.branchName, user.isDeleted ? "Inactive" : "Active", user.createdAt]),
  ).length

  const roleMatches = roles.data?.filter((role) =>
    roleFilter(role) &&
    matches([
      role.name,
      roleName(role.parentRoleId) || "—",
      role.description ?? "",
      [...new Set(role.permissions.map((key) => screenLabel(key.split(".")[0])))].join(", "),
      role.permissions.length,
      users.data?.filter((user) => user.roleId === role.id).length ?? 0,
    ]),
  ).length

  const branchMatches = branches.data?.filter((branch) =>
    matches([branch.code, branch.name, branch.isDeleted ? "Deleted" : "Active", branch.createdAt]),
  ).length

  const warehouseMatches = warehouses.data?.filter((warehouse) =>
    matches([
      warehouse.name,
      warehouse.separateVerifierAndIssuer ? "Two people" : "One person may do both",
      warehouse.isDeleted ? "Deleted" : "Active",
      warehouse.createdAt,
    ]),
  ).length

  const sections = [
    canViewUsers && { id: "users", label: "Users", count: userMatches },
    canViewRoles && { id: "roles", label: "Roles", count: roleMatches },
    canViewBranches && { id: "branches", label: "Branches", count: branchMatches },
    canViewWarehouses && { id: "warehouses", label: "Warehouses", count: warehouseMatches },
    can("SETTINGS.VIEW") && { id: "settings", label: "Company settings" },
    can("DROPDOWNS.VIEW") && { id: "dropdowns", label: "Dropdowns" },
    can("APPROVALS.VIEW") && { id: "approvals", label: "Approvals" },
    can("PRODUCT_SYNC.VIEW") && { id: "product-sync", label: "Product sync" },
  ].filter((section) => section !== false)

  const chosen = sections.find((section) => section.id === searchParams.get("section")) ?? sections[0]

  // While searching, stay on the chosen tab if it has matches; otherwise show the first tab that has some.
  const active =
    search && !chosen?.count ? (sections.find((section) => section.count) ?? chosen) : chosen

  // Changing tab keeps the search but sends the grids back to page 1.
  const openSection = (id: string) =>
    setSearchParams((params) => {
      const next = new URLSearchParams({ section: id })
      const q = params.get("q")
      // Product sync searches by SKU on its own (`?sku=`); a leftover `q` would send it straight back to a tab with matches.
      if (q && id !== "product-sync") next.set("q", q)
      for (const name of ["userBranch", "userRole", "managedBy"]) {
        const value = params.get(name)
        if (value) next.set(name, value)
      }
      return next
    })

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        {active?.id !== "product-sync" && (canViewUsers || canViewRoles || canViewBranches || canViewWarehouses) && (
          <SearchInput placeholder="Search users, roles, branches and warehouses…" />
        )}
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
          <p className="text-sm text-muted-foreground">People, what they can do, and how the company runs the app.</p>
        </div>
        {/* One create button, for the open tab. */}
        {active?.id === "users" && canViewRoles && can("USERS.CREATE") && (
          <CreateProfileDialog
            roles={roles.data?.filter((role) => role.canManage) ?? []}
            branches={branches.data?.filter((branch) => !branch.isDeleted) ?? []}
            trigger={<CreateButton label="New user" />}
            onCreated={() => openSection("users")}
          />
        )}
        {active?.id === "roles" && can("ROLES.CREATE") && (
          <CreateRoleDialog
            roles={roles.data ?? []}
            trigger={<CreateButton label="New role" />}
            onCreated={() => openSection("roles")}
          />
        )}
        {active?.id === "branches" && can("BRANCHES.CREATE") && (
          <BranchDialog trigger={<CreateButton label="New branch" />} />
        )}
        {active?.id === "warehouses" && can("WAREHOUSES.CREATE") && (
          <WarehouseDialog trigger={<CreateButton label="New warehouse" />} />
        )}
      </div>
      <div className="space-y-4">
        {/* Section tabs: one frosted row, wrapping when the screen is too narrow. */}
        <nav className="flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl border border-foreground/10 bg-card/60 p-1 shadow-xs">
          {sections.map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              aria-current={active?.id === id ? "page" : undefined}
              onClick={() => openSection(id)}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                active?.id === id
                  ? "bg-card font-semibold text-foreground shadow-sm"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
              {count !== undefined && (
                <span
                  className={cn(
                    "text-xs font-normal tabular-nums",
                    // While searching, tabs with matches glow with their match count.
                    search && count > 0
                      ? "rounded-full bg-primary px-1.5 text-primary-foreground shadow-[0_0_0_3px] shadow-primary/25"
                      : "text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {active?.id === "users" && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Select value={userBranch ?? "all"} onValueChange={(value) => setFilters({ userBranch: value === "all" ? null : value })}>
                <SelectTrigger className={cn(glass, "h-10")} aria-label="Branch">
                  <span className="text-muted-foreground">Branch:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any</SelectItem>
                  {branches.data?.map((branch) => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={userRole ?? "all"} onValueChange={(value) => setFilters({ userRole: value === "all" ? null : value })}>
                <SelectTrigger className={cn(glass, "h-10")} aria-label="Role">
                  <span className="text-muted-foreground">Role:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any</SelectItem>
                  {roles.data?.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {active?.id === "users" && (
            <DataGrid
              rowFilter={userFilter}
              columns={userColumns}
              query={users}
              label="users"
              urlKey="users"
              getRowId={(user) => user.id}
              rowActions={
                can("USERS.EDIT")
                  ? (user) =>
                      (user.canManage || user.id === me?.id) && (
                        <Button variant="outline" size="sm" asChild>
                          <Link to={`/admin/users/${user.id}/edit`} aria-label={`Edit ${user.name}`}>
                            <PencilIcon />
                            Edit
                          </Link>
                        </Button>
                      )
                  : undefined
              }
            />
          )}
          {active?.id === "roles" && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Select value={managedBy ?? "all"} onValueChange={(value) => setFilters({ managedBy: value === "all" ? null : value })}>
                <SelectTrigger className={cn(glass, "h-10")} aria-label="Managed by">
                  <span className="text-muted-foreground">Managed by:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any</SelectItem>
                  {roles.data
                    ?.filter((role) => roles.data.some((child) => child.parentRoleId === role.id))
                    .map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {role.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {active?.id === "roles" && (
            <DataGrid
              rowFilter={roleFilter}
              columns={roleColumns}
              query={roles}
              label="roles"
              urlKey="roles"
              getRowId={(role) => role.id}
              rowActions={
                can("ROLES.EDIT")
                  ? (role) =>
                      role.canManage && (
                        <Button variant="outline" size="sm" asChild>
                          <Link to={`/admin/roles/${role.id}/edit`} aria-label={`Edit ${role.name} role`}>
                            <PencilIcon />
                            Edit
                          </Link>
                        </Button>
                      )
                  : undefined
              }
            />
          )}
          {active?.id === "branches" && <BranchesCard />}
          {active?.id === "warehouses" && <WarehousesCard />}
          {active?.id === "settings" && <SettingsCard />}
          {active?.id === "dropdowns" && <DropdownsCard />}
          {active?.id === "approvals" && <ApprovalsCard />}
          {active?.id === "product-sync" && <ProductSyncCard />}
        </div>
      </div>
    </div>
  )
}

// The page's main button (black in light, white in dark). Used as a dialog's trigger, so the
// trigger's props and ref go on to the button (React 19 passes ref as a prop).
function CreateButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button variant="strong" className="h-10 px-4" {...props}>
      <PlusIcon />
      {label}
    </Button>
  )
}
