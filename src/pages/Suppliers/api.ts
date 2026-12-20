import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { loadSavedList } from "@/app/browserStore"
import { mergeRows } from "@/app/liveList"
import { http } from "@/lib/http"
import { pick } from "@/lib/utils"
import { supplierRowFields, type NewSupplier, type Supplier, type SupplierRow, type SupplierUpdate } from "./types"

// Every active supplier as a list row, so the grid can search, sort and page them in the browser. The copy saved in the
// browser plus what changed since, or every row in one request (app/browserStore.ts).
export function fetchSuppliers(): Promise<SupplierRow[]> {
  return loadSavedList<SupplierRow>("suppliers", "/suppliers/sync", supplierRowFields)
}

// The rows of the suppliers a live event named (at most 100), deleted ones included. Not cached by the server, so
// never older than the event.
export async function fetchSuppliersByIds(ids: string[]): Promise<SupplierRow[]> {
  const { data } = await http.get<SupplierRow[]>("/suppliers/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// A saved supplier as the list holds it.
const listRow = (supplier: Supplier): SupplierRow => pick(supplier, supplierRowFields)

// Every supplier that isn't deleted, loaded once per session, starting at sign-in (app/masterData.ts), and then kept
// up to date by the live stream (./live.ts), so it never goes stale.
export const suppliersQuery = queryOptions({
  queryKey: ["suppliers", "list"],
  queryFn: fetchSuppliers,
  staleTime: Infinity,
  gcTime: Infinity,
})

export function useSuppliers() {
  return useQuery(suppliersQuery)
}

export function useSupplier(id: string) {
  return useQuery({
    queryKey: ["suppliers", "detail", id],
    queryFn: async () => (await http.get<Supplier>(`/suppliers/${id}`)).data,
  })
}

export function useCreateSupplier() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (body: NewSupplier) => (await http.post<Supplier>("/suppliers", body)).data,
    onSuccess: (supplier) => {
      queryClient.setQueryData<SupplierRow[]>(["suppliers", "list"], (list) => list && mergeRows(list, [listRow(supplier)]))
      void queryClient.invalidateQueries({ queryKey: ["suppliers", "detail"] })
      toast.success(`Created supplier "${supplier.name}"`)
    },
    onError: (error) => toast.error(`Could not create supplier: ${error.message}`),
  })
}

export function useUpdateSupplier() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...changes }: SupplierUpdate) => (await http.patch<Supplier>(`/suppliers/${id}`, changes)).data,
    onSuccess: (supplier) => {
      queryClient.setQueryData<SupplierRow[]>(["suppliers", "list"], (list) => list && mergeRows(list, [listRow(supplier)]))
      void queryClient.invalidateQueries({ queryKey: ["suppliers", "detail"] })
      toast.success(`Saved supplier "${supplier.name}"`)
    },
    onError: (error) => toast.error(`Could not save supplier: ${error.message}`),
  })
}

// Soft delete: the server sets isDeleted = true. `useUpdateSupplier` with { isDeleted: false } restores it.
export function useDeleteSupplier() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await http.delete(`/suppliers/${id}`)
    },
    onSuccess: (_, id) => {
      queryClient.setQueryData<SupplierRow[]>(["suppliers", "list"], (list) => list?.filter((supplier) => supplier.id !== id))
      void queryClient.invalidateQueries({ queryKey: ["suppliers", "detail"] })
      toast.success("Deleted the supplier")
    },
    onError: (error) => toast.error(`Could not delete supplier: ${error.message}`),
  })
}
