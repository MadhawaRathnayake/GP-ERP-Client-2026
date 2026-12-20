import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { loadSavedList } from "@/app/browserStore"
import { mergeRows } from "@/app/liveList"
import { http } from "@/lib/http"
import { pick } from "@/lib/utils"
import { customerRowFields, type Customer, type CustomerRow, type CustomerUpdate, type NewCustomer } from "./types"

// Every active customer as a list row, so the grid can search, sort and page them in the browser. The copy saved in the
// browser plus what changed since, or every row in one request (app/browserStore.ts).
export function fetchCustomers(): Promise<CustomerRow[]> {
  return loadSavedList<CustomerRow>("customers", "/customers/sync", customerRowFields)
}

export async function fetchCustomer(id: string): Promise<Customer> {
  const { data } = await http.get<Customer>(`/customers/${id}`)
  return data
}

export async function createCustomer(newCustomer: NewCustomer): Promise<Customer> {
  const { data } = await http.post<Customer>("/customers", newCustomer)
  return data
}

export async function updateCustomer({ id, ...changes }: CustomerUpdate): Promise<Customer> {
  const { data } = await http.patch<Customer>(`/customers/${id}`, changes)
  return data
}

// Soft delete: the server sets isDeleted = true. `updateCustomer({ id, isDeleted: false })` restores it.
export async function deleteCustomer(id: string): Promise<void> {
  await http.delete(`/customers/${id}`)
}

// The rows of the customers a live event named (at most 100), deleted ones included. Not cached by the server, so
// never older than the event.
export async function fetchCustomersByIds(ids: string[]): Promise<CustomerRow[]> {
  const { data } = await http.get<CustomerRow[]>("/customers/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// A saved customer as the list holds it.
const listRow = (customer: Customer): CustomerRow => pick(customer, customerRowFields)

// Every customer that isn't deleted, loaded once per session, starting at sign-in (app/masterData.ts), and then kept
// up to date by the live stream (./live.ts), so it never goes stale.
export const customersQuery = queryOptions({
  queryKey: ["customers", "list"],
  queryFn: fetchCustomers,
  staleTime: Infinity,
  gcTime: Infinity,
})

export function useCustomers() {
  return useQuery(customersQuery)
}

export function useCustomer(id: string) {
  return useQuery({ queryKey: ["customers", "detail", id], queryFn: () => fetchCustomer(id) })
}

export function useCreateCustomer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createCustomer,
    onSuccess: (customer) => {
      queryClient.setQueryData<CustomerRow[]>(["customers", "list"], (list) => list && mergeRows(list, [listRow(customer)]))
      void queryClient.invalidateQueries({ queryKey: ["customers", "detail"] })
      toast.success(`Created customer "${customer.name}"`)
    },
    onError: (error) => {
      toast.error(`Could not create customer: ${error.message}`)
    },
  })
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateCustomer,
    onSuccess: (customer) => {
      queryClient.setQueryData<CustomerRow[]>(["customers", "list"], (list) => list && mergeRows(list, [listRow(customer)]))
      void queryClient.invalidateQueries({ queryKey: ["customers", "detail"] })
      toast.success(`Saved customer "${customer.name}"`)
    },
    onError: (error) => {
      toast.error(`Could not save customer: ${error.message}`)
    },
  })
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteCustomer,
    onSuccess: (_, id) => {
      queryClient.setQueryData<CustomerRow[]>(["customers", "list"], (list) => list?.filter((customer) => customer.id !== id))
      void queryClient.invalidateQueries({ queryKey: ["customers", "detail"] })
      toast.success("Deleted the customer")
    },
    onError: (error) => {
      toast.error(`Could not delete customer: ${error.message}`)
    },
  })
}
