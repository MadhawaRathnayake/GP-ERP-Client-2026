import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { UnitInput } from "@/pages/SerialItems/types"
import type { DeliveryFields, GoodsReceivedNote, GoodsReceivedNoteSource, GoodsReceivedNoteSummary, OrderReceipt } from "./types"

// The list's window, without lines: the goods received notes made in the last 3 months and every older one still open (draft or partially completed), so
// the grid can search, sort and page them in the browser. Older ones are found with searchGoodsReceivedNotes.
export function fetchGoodsReceivedNotes(): Promise<GoodsReceivedNoteSummary[]> {
  return fetchAll<GoodsReceivedNoteSummary>("/goods-received-notes", { since: listSince })
}

export async function fetchGoodsReceivedNote(id: string): Promise<GoodsReceivedNote> {
  const { data } = await http.get<GoodsReceivedNote>(`/goods-received-notes/${id}`)
  return data
}

// The draft GRN of an approved purchase order or international IR; that document becomes "GRN created".
export async function createGoodsReceivedNote({ document, id }: GoodsReceivedNoteSource, requestKey: string): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/${document}/${id}/goods-received-note`, undefined, { headers: { "Idempotency-Key": requestKey } })
  return data
}

export async function addDelivery({ id, ...delivery }: DeliveryFields & { id: number }, requestKey: string): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/goods-received-notes/${id}/deliveries`, delivery, { headers: { "Idempotency-Key": requestKey } })
  return data
}

// Once in stock, the server moves the difference, or refuses when what comes out has been sold, committed or moved.
export async function editDelivery({ id, deliveryNo, ...delivery }: DeliveryFields & { id: number; deliveryNo: number }): Promise<GoodsReceivedNote> {
  const { data } = await http.put<GoodsReceivedNote>(`/goods-received-notes/${id}/deliveries/${deliveryNo}`, delivery)
  return data
}

export async function markPartiallyCompleted(id: number): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/goods-received-notes/${id}/mark-partially-completed`)
  return data
}

export async function completeGoodsReceivedNote(id: number): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/goods-received-notes/${id}/complete`)
  return data
}

export async function completeIncompleteGoodsReceivedNote({ id, reason }: { id: number; reason: string }): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/goods-received-notes/${id}/complete-incomplete`, { reason })
  return data
}

export async function cancelGoodsReceivedNote({ id, reason }: { id: number; reason: string }): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/goods-received-notes/${id}/cancel`, { reason })
  return data
}

// Serials for units of a serial-tracked line; each unit goes into stock in the warehouse.
export async function addSerials({
  id,
  ...body
}: {
  id: number
  warehouseId: number
  productId: string
  units: UnitInput[]
}): Promise<GoodsReceivedNote> {
  const { data } = await http.post<GoodsReceivedNote>(`/goods-received-notes/${id}/serials`, body)
  return data
}

export async function fetchOrderReceipt(internalRequisitionId: string): Promise<OrderReceipt> {
  const { data } = await http.get<OrderReceipt>(`/goods-received-notes/orders/${internalRequisitionId}`)
  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentGoodsReceivedNotes(): Promise<GoodsReceivedNoteSummary[]> {
  const { data } = await http.get<{ data: GoodsReceivedNoteSummary[] }>("/goods-received-notes", { params: { page: 1, limit: 100 } })
  return data.data
}

// The server's search over every one of the goods received notes, of any age (Advanced search): the newest `limit` matches
// (at most 1,000) and how many there are. Every word of 3+ characters in `q` must match.
export async function searchGoodsReceivedNotes(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: GoodsReceivedNoteSummary[]; total: number }>("/goods-received-notes", { params: { limit: 250, ...params } })
  return data
}

// How many there are in all (not deleted), for "1,318 of 28,585 …".
export async function fetchGoodsReceivedNoteCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/goods-received-notes", { params: { limit: 1 } })
  return data.total
}

// The rows of the GRNs a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchGoodsReceivedNotesByIds(ids: number[]): Promise<GoodsReceivedNoteSummary[]> {
  const { data } = await http.get<GoodsReceivedNoteSummary[]>("/goods-received-notes/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// The list's window (see fetchGoodsReceivedNotes), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useGoodsReceivedNotes() {
  return useQuery({
    queryKey: ["goods-received-notes", "list"],
    queryFn: async () => mergeRows(await fetchGoodsReceivedNotes(), await fetchRecentGoodsReceivedNotes(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useGoodsReceivedNoteSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["goods-received-notes", "search", q, filters],
    queryFn: () => searchGoodsReceivedNotes({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useGoodsReceivedNoteCount() {
  return useQuery({ queryKey: ["goods-received-notes", "count"], queryFn: fetchGoodsReceivedNoteCount })
}

export function useGoodsReceivedNote(id: string) {
  return useQuery({ queryKey: ["goods-received-notes", "detail", id], queryFn: () => fetchGoodsReceivedNote(id) })
}

// requestKey: one per open page, so a second press returns the GRN the first made.
export function useCreateGoodsReceivedNote(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (source: GoodsReceivedNoteSource) => createGoodsReceivedNote(source, requestKey),
    onSuccess: (note) => {
      // Its purchase order or IR is now "GRN created".
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      toast.success(`Created draft GRN ${note.grnNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not create the GRN: ${error.message}`)
    },
  })
}

// requestKey: one per open delivery form, so a second press doesn't record the same delivery twice.
export function useAddDelivery(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (delivery: DeliveryFields & { id: number }) => addDelivery(delivery, requestKey),
    onSuccess: (note) => {
      // Once in stock, a delivery moves stock and serials make units. Stock updates by itself (live stock).
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
      toast.success(`Delivery entered on ${note.grnNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the delivery: ${error.message}`)
    },
  })
}

export function useEditDelivery() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: editDelivery,
    onSuccess: (note) => {
      // Stock updates by itself (live stock).
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
      toast.success(`Delivery saved on ${note.grnNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the delivery: ${error.message}`)
    },
  })
}

export function useMarkPartiallyCompleted() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: markPartiallyCompleted,
    onSuccess: (note) => {
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`${note.grnNumber} marked partially completed: the entered goods are in stock`)
    },
    onError: (error) => {
      toast.error(`Could not mark the GRN partially completed: ${error.message}`)
    },
  })
}

export function useCompleteGoodsReceivedNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: completeGoodsReceivedNote,
    onSuccess: (note) => {
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Completed ${note.grnNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not complete the GRN: ${error.message}`)
    },
  })
}

export function useCompleteIncompleteGoodsReceivedNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: completeIncompleteGoodsReceivedNote,
    onSuccess: (note) => {
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      toast.success(`Completed ${note.grnNumber} as an incomplete delivery`)
    },
    onError: (error) => {
      toast.error(`Could not complete the GRN: ${error.message}`)
    },
  })
}

export function useCancelGoodsReceivedNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelGoodsReceivedNote,
    onSuccess: (note) => {
      // Its purchase order or IR stays "GRN created" and can now be cancelled.
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["internal-requisitions", "detail"] })
      toast.success(`Cancelled ${note.grnNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the GRN: ${error.message}`)
    },
  })
}

export function useAddSerials() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: addSerials,
    onSuccess: (note) => {
      // Once in stock, a delivery moves stock and serials make units. Stock updates by itself (live stock).
      queryClient.setQueryData<GoodsReceivedNoteSummary[]>(["goods-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["goods-received-notes", "order"] })
      void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
      toast.success(`Serial numbers saved on ${note.grnNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the serial numbers: ${error.message}`)
    },
  })
}

// The IR and PO pages pass `enabled` only when the user may view GRNs and the order can have them.
export function useOrderReceipt(internalRequisitionId: string, enabled = true) {
  return useQuery({
    queryKey: ["goods-received-notes", "order", internalRequisitionId],
    queryFn: () => fetchOrderReceipt(internalRequisitionId),
    enabled,
  })
}
