import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useMe } from "@/app/auth"
import { http } from "@/lib/http"
import type {
  ApprovalRule,
  Branch,
  BranchUpdate,
  NewBranch,
  NewRole,
  NewUser,
  NewWarehouse,
  Permission,
  Role,
  RoleUpdate,
  User,
  UserDropdown,
  UserDropdownUpdate,
  UserUpdate,
  Warehouse,
  WarehouseUpdate,
} from "./types"

// Includes deactivated users so they can be found and reactivated.
export async function fetchUsers(): Promise<User[]> {
  const { data } = await http.get<User[]>("/users", { params: { includeDeleted: true } })
  return data
}

export async function fetchUser(id: string): Promise<User> {
  const { data } = await http.get<User>(`/users/${id}`)
  return data
}

export async function createUser(newUser: NewUser): Promise<User> {
  const { data } = await http.post<User>("/users", newUser)
  return data
}

export async function updateUser({ id, ...changes }: UserUpdate): Promise<User> {
  const { data } = await http.patch<User>(`/users/${id}`, changes)
  return data
}

export async function fetchRoles(): Promise<Role[]> {
  const { data } = await http.get<Role[]>("/roles")
  return data
}

export async function fetchRole(id: string): Promise<Role> {
  const { data } = await http.get<Role>(`/roles/${id}`)
  return data
}

export async function createRole(newRole: NewRole): Promise<Role> {
  const { data } = await http.post<Role>("/roles", newRole)
  return data
}

export async function updateRole({ id, ...changes }: RoleUpdate): Promise<Role> {
  const { data } = await http.patch<Role>(`/roles/${id}`, changes)
  return data
}

export async function fetchPermissions(): Promise<Permission[]> {
  const { data } = await http.get<Permission[]>("/permissions")
  return data
}

export async function fetchUserDropdowns(): Promise<UserDropdown[]> {
  const { data } = await http.get<UserDropdown[]>("/dropdowns")
  return data
}

export async function updateUserDropdown({ code, ...changes }: UserDropdownUpdate): Promise<UserDropdown> {
  const { data } = await http.patch<UserDropdown>(`/dropdowns/${code}`, changes)
  return data
}

export async function fetchApprovalRules(): Promise<ApprovalRule[]> {
  const { data } = await http.get<ApprovalRule[]>("/approvals/rules")
  return data
}

export async function updateApprovalRule({ screen, isRequired }: Pick<ApprovalRule, "screen" | "isRequired">): Promise<ApprovalRule> {
  const { data } = await http.patch<ApprovalRule>(`/approvals/rules/${screen}`, { isRequired })
  return data
}

// `enabled` = false skips the request (the user can't view users).
export function useUsers(enabled = true) {
  return useQuery({ queryKey: ["users"], queryFn: fetchUsers, enabled })
}

export function useUser(id: string) {
  return useQuery({ queryKey: ["users", id], queryFn: () => fetchUser(id) })
}

export function useCreateUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createUser,
    onSuccess: (user) => {
      void queryClient.invalidateQueries({ queryKey: ["users"] })
      toast.success(`Created user ${user.name}`)
    },
    onError: (error) => {
      toast.error(`Could not create user: ${error.message}`)
    },
  })
}

export function useUpdateUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateUser,
    onSuccess: (user) => {
      void queryClient.invalidateQueries({ queryKey: ["users"] })
      // The signed-in user may have changed their own name or role.
      void queryClient.invalidateQueries({ queryKey: ["me"] })
      toast.success(`Saved changes for ${user.name}`)
    },
    onError: (error) => {
      toast.error(`Could not save changes: ${error.message}`)
    },
  })
}

// `enabled` = false skips the request (the user can't view roles).
export function useRoles(enabled = true) {
  return useQuery({ queryKey: ["roles"], queryFn: fetchRoles, enabled })
}

export function useRole(id: string) {
  return useQuery({ queryKey: ["roles", id], queryFn: () => fetchRole(id) })
}

export function useCreateRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createRole,
    onSuccess: (role) => {
      void queryClient.invalidateQueries({ queryKey: ["roles"] })
      toast.success(`Created role "${role.name}"`)
    },
    onError: (error) => {
      toast.error(`Could not create role: ${error.message}`)
    },
  })
}

export function useUpdateRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateRole,
    onSuccess: (role) => {
      void queryClient.invalidateQueries({ queryKey: ["roles"] })
      // Users show their role's name, and the signed-in user's permissions may come from this role.
      void queryClient.invalidateQueries({ queryKey: ["users"] })
      void queryClient.invalidateQueries({ queryKey: ["me"] })
      toast.success(`Saved changes for role "${role.name}"`)
    },
    onError: (error) => {
      toast.error(`Could not save role: ${error.message}`)
    },
  })
}

// Defined in the server's code, so they rarely change.
export function usePermissions() {
  return useQuery({ queryKey: ["permissions"], queryFn: fetchPermissions, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}

export function useUserDropdowns() {
  return useQuery({ queryKey: ["dropdowns"], queryFn: fetchUserDropdowns })
}

export function useUpdateUserDropdown() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateUserDropdown,
    onSuccess: (dropdown) => {
      void queryClient.invalidateQueries({ queryKey: ["dropdowns"] })
      // The quotation form's sales manager list and the delivery notes' verifier and issuer lists come from these.
      void queryClient.invalidateQueries({ queryKey: ["quotations", "sales-managers"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "item-verifiers"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "item-issuers"] })
      toast.success(`Saved the "${dropdown.label}" dropdown`)
    },
    onError: (error) => {
      toast.error(`Could not save the dropdown: ${error.message}`)
    },
  })
}

export function useApprovalRules() {
  return useQuery({ queryKey: ["approval-rules"], queryFn: fetchApprovalRules })
}

// Saves the screens whose setting changed.
export function useSaveApprovalRules() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (changes: Pick<ApprovalRule, "screen" | "isRequired">[]) => Promise.all(changes.map(updateApprovalRule)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["approval-rules"] })
      toast.success("Saved the approval settings")
    },
    onError: (error) => {
      toast.error(`Could not save the approval setting: ${error.message}`)
    },
  })
}

// Includes deleted branches, so the Branches card can restore them; forms offer only the others.
export async function fetchBranches(): Promise<Branch[]> {
  const { data } = await http.get<Branch[]>("/branches", { params: { includeDeleted: true } })
  return data
}

export async function createBranch(newBranch: NewBranch): Promise<Branch> {
  const { data } = await http.post<Branch>("/branches", newBranch)
  return data
}

export async function updateBranch({ id, ...changes }: BranchUpdate): Promise<Branch> {
  const { data } = await http.patch<Branch>(`/branches/${id}`, changes)
  return data
}

export async function deleteBranch(id: number): Promise<void> {
  await http.delete(`/branches/${id}`)
}

// Every user may read them; they rarely change.
export function useBranches() {
  return useQuery({ queryKey: ["branches"], queryFn: fetchBranches, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}

export function useCreateBranch() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createBranch,
    onSuccess: (branch) => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] })
      toast.success(`Created branch ${branch.code} ${branch.name}`)
    },
    onError: (error) => {
      toast.error(`Could not create branch: ${error.message}`)
    },
  })
}

export function useUpdateBranch() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateBranch,
    onSuccess: (branch) => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] })
      // Users show their branch's name, the signed-in user's own one too.
      void queryClient.invalidateQueries({ queryKey: ["users"] })
      void queryClient.invalidateQueries({ queryKey: ["me"] })
      toast.success(`Saved branch ${branch.code} ${branch.name}`)
    },
    onError: (error) => {
      toast.error(`Could not save branch: ${error.message}`)
    },
  })
}

export function useDeleteBranch() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteBranch,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] })
      toast.success("Deleted the branch")
    },
    onError: (error) => {
      toast.error(`Could not delete branch: ${error.message}`)
    },
  })
}

// The name of a document's branch (its branchId); undefined while the branches load. Deleted branches are in the list,
// so an old document still shows its branch.
export function useBranchName(id: number | undefined) {
  const { data: branches } = useBranches()

  return branches?.find((branch) => branch.id === id)?.name
}

// Includes deleted warehouses, so the Warehouses card can restore them; forms will offer only the others.
export async function fetchWarehouses(): Promise<Warehouse[]> {
  const { data } = await http.get<Warehouse[]>("/warehouses", { params: { includeDeleted: true } })
  return data
}

export async function createWarehouse(newWarehouse: NewWarehouse): Promise<Warehouse> {
  const { data } = await http.post<Warehouse>("/warehouses", newWarehouse)
  return data
}

export async function updateWarehouse({ id, ...changes }: WarehouseUpdate): Promise<Warehouse> {
  const { data } = await http.patch<Warehouse>(`/warehouses/${id}`, changes)
  return data
}

export async function deleteWarehouse(id: number): Promise<void> {
  await http.delete(`/warehouses/${id}`)
}

export function useWarehouses() {
  return useQuery({ queryKey: ["warehouses"], queryFn: fetchWarehouses, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createWarehouse,
    onSuccess: (warehouse) => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] })
      toast.success(`Created warehouse ${warehouse.name}`)
    },
    onError: (error) => {
      toast.error(`Could not create warehouse: ${error.message}`)
    },
  })
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateWarehouse,
    onSuccess: (warehouse) => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] })
      toast.success(`Saved warehouse ${warehouse.name}`)
    },
    onError: (error) => {
      toast.error(`Could not save warehouse: ${error.message}`)
    },
  })
}

export function useDeleteWarehouse() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteWarehouse,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] })
      toast.success("Deleted the warehouse")
    },
    onError: (error) => {
      toast.error(`Could not delete warehouse: ${error.message}`)
    },
  })
}

// A warehouse's name, for a document or unit that names it by id (deleted ones included).
export function useWarehouseName(id: number | null | undefined) {
  const { data: warehouses } = useWarehouses()

  return warehouses?.find((warehouse) => warehouse.id === id)?.name
}

// Which permissions the signed-in user may give to or take from the roles they manage, as the server checks it: the
// Super Admin any; an admin only those their own role has, and never the Super-Admin-only ones.
export function useCanGrant() {
  const { data: me } = useMe()

  return (permission: Permission) =>
    me !== undefined && (me.isSuperAdmin || (!permission.superAdminOnly && me.permissions.includes(permission.key)))
}
