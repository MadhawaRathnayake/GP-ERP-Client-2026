import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { BatchInput, NewStockTransfer, StockTransfer, StockTransferSummary, StockTransferUpdate } from "./types"

// The list's window, without lines: the stock transfers made in the last 3 months and every older one still open
// (pending, approved or in transit), so the grid can search, sort and page them in the browser. Older ones are found
// with searchStockTransfers.
export function fetchStockTransfers(): Promise<StockTransferSummary[]> {
  return fetchAll<StockTransferSummary>("/stock-transfers", { since: listSince })
}

export async function fetchStockTransfer(id: string): Promise<StockTransfer> {
  const { data } = await http.get<StockTransfer>(`/stock-transfers/${id}`)

  return data
}

export async function createStockTransfer(body: NewStockTransfer, requestKey: string): Promise<StockTransfer> {
  const { data } = await http.post<StockTransfer>("/stock-transfers", body, { headers: { "Idempotency-Key": requestKey } })

  return data
}

export async function updateStockTransfer({ id, ...changes }: StockTransferUpdate): Promise<StockTransfer> {
  const { data } = await http.patch<StockTransfer>(`/stock-transfers/${id}`, changes)

  return data
}

export async function approveStockTransfer(id: number): Promise<StockTransfer> {
  const { data } = await http.post<StockTransfer>(`/stock-transfers/${id}/approve`)

  return data
}

export async function rejectStockTransfer({ id, reason }: { id: number; reason: string }): Promise<StockTransfer> {
  const { data } = await http.post<StockTransfer>(`/stock-transfers/${id}/reject`, { reason })

  return data
}

export async function cancelStockTransfer({ id, reason }: { id: number; reason: string }): Promise<StockTransfer> {
  const { data } = await http.post<StockTransfer>(`/stock-transfers/${id}/cancel`, { reason })

  return data
}

export async function sendShipment({ id, ...body }: BatchInput, requestKey: string): Promise<StockTransfer> {
  const { data } = await http.post<StockTransfer>(`/stock-transfers/${id}/shipments`, body, { headers: { "Idempotency-Key": requestKey } })

  return data
}

export async function receiveGoods({ id, ...body }: BatchInput, requestKey: string): Promise<StockTransfer> {
  const { data } = await http.post<StockTransfer>(`/stock-transfers/${id}/receipts`, body, { headers: { "Idempotency-Key": requestKey } })

  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentStockTransfers(): Promise<StockTransferSummary[]> {
  const { data } = await http.get<{ data: StockTransferSummary[] }>("/stock-transfers", { params: { page: 1, limit: 100 } })

  return data.data
}

// The server's search over every stock transfer, of any age (Advanced search): the newest `limit` matches (at most
// 1,000) and how many there are. Every word of 3+ characters in `q` must match part of the number.
export async function searchStockTransfers(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: StockTransferSummary[]; total: number }>("/stock-transfers", { params: { limit: 250, ...params } })

  return data
}

// How many there are in all (not deleted), for "120 of 1,318 …".
export async function fetchStockTransferCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/stock-transfers", { params: { limit: 1 } })

  return data.total
}

// The rows of the transfers a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchStockTransfersByIds(ids: number[]): Promise<StockTransferSummary[]> {
  const { data } = await http.get<StockTransferSummary[]>("/stock-transfers/by-ids", { params: { ids: ids.join(",") } })

  return data
}

// The list's window (see fetchStockTransfers), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useStockTransfers() {
  return useQuery({
    queryKey: ["stock-transfers", "list"],
    queryFn: async () => mergeRows(await fetchStockTransfers(), await fetchRecentStockTransfers(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useStockTransferSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["stock-transfers", "search", q, filters],
    queryFn: () => searchStockTransfers({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useStockTransferCount() {
  return useQuery({ queryKey: ["stock-transfers", "count"], queryFn: fetchStockTransferCount })
}

export function useStockTransfer(id: string) {
  return useQuery({ queryKey: ["stock-transfers", "detail", id], queryFn: () => fetchStockTransfer(id) })
}

// Every action changes stock, which updates by itself (live stock); serial units move with shipments and receipts.
// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateStockTransfer(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewStockTransfer) => createStockTransfer(body, requestKey),
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      toast.success(`Created stock transfer ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not create the stock transfer: ${error.message}`)
    },
  })
}

export function useUpdateStockTransfer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateStockTransfer,
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers", "detail"] })
      toast.success(`Saved stock transfer ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the stock transfer: ${error.message}`)
    },
  })
}

export function useApproveStockTransfer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: approveStockTransfer,
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers", "detail"] })
      toast.success(`Approved stock transfer ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not approve the stock transfer: ${error.message}`)
    },
  })
}

export function useRejectStockTransfer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: rejectStockTransfer,
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers", "detail"] })
      toast.success(`Rejected stock transfer ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not reject the stock transfer: ${error.message}`)
    },
  })
}

export function useCancelStockTransfer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelStockTransfer,
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers", "detail"] })
      toast.success(`Cancelled stock transfer ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the stock transfer: ${error.message}`)
    },
  })
}

// requestKey: one per open shipment form, so a second press doesn't record the same shipment twice.
export function useSendShipment(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (batch: BatchInput) => sendShipment(batch, requestKey),
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
      toast.success(`Shipment sent on ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not send the shipment: ${error.message}`)
    },
  })
}

// requestKey: one per open receipt form, so a second press doesn't record the same receipt twice.
export function useReceiveGoods(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (batch: BatchInput) => receiveGoods(batch, requestKey),
    onSuccess: (transfer) => {
      queryClient.setQueryData<StockTransferSummary[]>(["stock-transfers", "list"], (list) => list && mergeRows(list, [transfer], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
      toast.success(`Goods received on ${transfer.stockTransferNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not receive the goods: ${error.message}`)
    },
  })
}
