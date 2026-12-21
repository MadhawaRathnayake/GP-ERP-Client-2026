import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { NewPurchaseOrder, PurchaseOrder, PurchaseOrderSummary, PurchaseOrderUpdate } from "./types"

// The list's window, without lines: the purchase orders made in the last 3 months and every older one pending, or approved with goods still to arrive, so
// the grid can search, sort and page them in the browser. Older ones are found with searchPurchaseOrders.
export function fetchPurchaseOrders(): Promise<PurchaseOrderSummary[]> {
  return fetchAll<PurchaseOrderSummary>("/purchase-orders", { since: listSince })
}

export async function fetchPurchaseOrder(id: string): Promise<PurchaseOrder> {
  const { data } = await http.get<PurchaseOrder>(`/purchase-orders/${id}`)

  return data
}

export async function createPurchaseOrder(body: NewPurchaseOrder, requestKey: string): Promise<PurchaseOrder> {
  const { data } = await http.post<PurchaseOrder>("/purchase-orders", body, { headers: { "Idempotency-Key": requestKey } })

  return data
}

export async function updatePurchaseOrder({ id, ...changes }: PurchaseOrderUpdate): Promise<PurchaseOrder> {
  const { data } = await http.patch<PurchaseOrder>(`/purchase-orders/${id}`, changes)

  return data
}

export async function approvePurchaseOrder(id: number): Promise<PurchaseOrder> {
  const { data } = await http.post<PurchaseOrder>(`/purchase-orders/${id}/approve`)

  return data
}

export async function rejectPurchaseOrder({ id, reason }: { id: number; reason: string }): Promise<PurchaseOrder> {
  const { data } = await http.post<PurchaseOrder>(`/purchase-orders/${id}/reject`, { reason })

  return data
}

export async function cancelPurchaseOrder({ id, reason }: { id: number; reason: string }): Promise<PurchaseOrder> {
  const { data } = await http.post<PurchaseOrder>(`/purchase-orders/${id}/cancel`, { reason })

  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentPurchaseOrders(): Promise<PurchaseOrderSummary[]> {
  const { data } = await http.get<{ data: PurchaseOrderSummary[] }>("/purchase-orders", { params: { page: 1, limit: 100 } })

  return data.data
}

// The server's search over every one of the purchase orders, of any age (Advanced search): the newest `limit` matches
// (at most 1,000) and how many there are. Every word of 3+ characters in `q` must match.
export async function searchPurchaseOrders(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: PurchaseOrderSummary[]; total: number }>("/purchase-orders", { params: { limit: 250, ...params } })

  return data
}

// How many there are in all (not deleted), for "1,318 of 28,585 …".
export async function fetchPurchaseOrderCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/purchase-orders", { params: { limit: 1 } })

  return data.total
}

// The rows of the purchase orders a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchPurchaseOrdersByIds(ids: number[]): Promise<PurchaseOrderSummary[]> {
  const { data } = await http.get<PurchaseOrderSummary[]>("/purchase-orders/by-ids", { params: { ids: ids.join(",") } })

  return data
}

// The list's window (see fetchPurchaseOrders), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function usePurchaseOrders() {
  return useQuery({
    queryKey: ["purchase-orders", "list"],
    queryFn: async () => mergeRows(await fetchPurchaseOrders(), await fetchRecentPurchaseOrders(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function usePurchaseOrderSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["purchase-orders", "search", q, filters],
    queryFn: () => searchPurchaseOrders({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function usePurchaseOrderCount() {
  return useQuery({ queryKey: ["purchase-orders", "count"], queryFn: fetchPurchaseOrderCount })
}

export function usePurchaseOrder(id: string) {
  return useQuery({ queryKey: ["purchase-orders", "detail", id], queryFn: () => fetchPurchaseOrder(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreatePurchaseOrder(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewPurchaseOrder) => createPurchaseOrder(body, requestKey),
    onSuccess: (order) => {
      // Creating approves the IR, and cancelling cancels it and its open GRN: refresh all three.
      queryClient.setQueryData<PurchaseOrderSummary[]>(["purchase-orders", "list"], (list) => list && mergeRows(list, [order], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Created purchase order ${order.purchaseOrderNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not create purchase order: ${error.message}`)
    },
  })
}

export function useUpdatePurchaseOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updatePurchaseOrder,
    onSuccess: (order) => {
      // Creating approves the IR, and cancelling cancels it and its open GRN: refresh all three.
      queryClient.setQueryData<PurchaseOrderSummary[]>(["purchase-orders", "list"], (list) => list && mergeRows(list, [order], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Saved purchase order ${order.purchaseOrderNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save purchase order: ${error.message}`)
    },
  })
}

export function useApprovePurchaseOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: approvePurchaseOrder,
    onSuccess: (order) => {
      // Creating approves the IR, and cancelling cancels it and its open GRN: refresh all three.
      queryClient.setQueryData<PurchaseOrderSummary[]>(["purchase-orders", "list"], (list) => list && mergeRows(list, [order], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Approved purchase order ${order.purchaseOrderNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not approve purchase order: ${error.message}`)
    },
  })
}

export function useRejectPurchaseOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: rejectPurchaseOrder,
    onSuccess: (order) => {
      // Creating approves the IR, and cancelling cancels it and its open GRN: refresh all three.
      queryClient.setQueryData<PurchaseOrderSummary[]>(["purchase-orders", "list"], (list) => list && mergeRows(list, [order], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Rejected purchase order ${order.purchaseOrderNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not reject purchase order: ${error.message}`)
    },
  })
}

export function useCancelPurchaseOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelPurchaseOrder,
    onSuccess: (order) => {
      // Creating approves the IR, and cancelling cancels it and its open GRN: refresh all three.
      queryClient.setQueryData<PurchaseOrderSummary[]>(["purchase-orders", "list"], (list) => list && mergeRows(list, [order], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Cancelled purchase order ${order.purchaseOrderNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel purchase order: ${error.message}`)
    },
  })
}
