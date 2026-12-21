import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { SalesManager } from "@/pages/MoneyDocuments/Quotations/types"
import type { NewRepair, Repair, RepairSummary, RepairUpdate } from "./types"

// The list's window: the repairs made in the last 3 months and every older one still open (in progress or completed),
// so the grid can search, sort and page them in the browser. Older ones are found with searchRepairs.
export function fetchRepairs(): Promise<RepairSummary[]> {
  return fetchAll<RepairSummary>("/repairs", { since: listSince })
}

export async function fetchRepair(id: string): Promise<Repair> {
  const { data } = await http.get<Repair>(`/repairs/${id}`)

  return data
}

// Its parts are held (committed) at once; the note becomes repairCreated.
export async function createRepair(body: NewRepair, requestKey: string): Promise<Repair> {
  const { data } = await http.post<Repair>("/repairs", body, { headers: { "Idempotency-Key": requestKey } })

  return data
}

// In progress only. `parts` replaces every part: added or increased ones are held, the rest given back.
export async function updateRepair({ id, ...changes }: RepairUpdate): Promise<Repair> {
  const { data } = await http.patch<Repair>(`/repairs/${id}`, changes)

  return data
}

// Needs the service charge and a unit scanned for every unit of each serial-tracked part; the parts leave stock.
export async function completeRepair(id: number): Promise<Repair> {
  const { data } = await http.post<Repair>(`/repairs/${id}/complete`)

  return data
}

// A completed repair back in progress: its used parts come back on hand, held for it.
export async function reopenRepair({ id, reason }: { id: number; reason: string }): Promise<Repair> {
  const { data } = await http.post<Repair>(`/repairs/${id}/reopen`, { reason })

  return data
}

// A unit (its serial or an accessory's) for one of the repair's parts: held for the repair, still in stock until it is
// completed. With newSerialProductId, `code` is registered as a new unit of that part's product.
export async function scanRepairSerial({ id, ...body }: { id: number; code: string; newSerialProductId?: string }) {
  const { data } = await http.post<{ serialItemId: number; serialNumber: string; sku: string; isNew: boolean }>(`/repairs/${id}/serials`, body)

  return data
}

export async function releaseRepairSerial({ id, serialItemId }: { id: number; serialItemId: number }): Promise<void> {
  await http.delete(`/repairs/${id}/serials/${serialItemId}`)
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentRepairs(): Promise<RepairSummary[]> {
  const { data } = await http.get<{ data: RepairSummary[] }>("/repairs", { params: { page: 1, limit: 100 } })

  return data.data
}

// The server's search over every repair, of any age (Advanced search): the newest `limit` matches (at most 1,000) and
// how many there are. Every word of 3+ characters in `q` must match part of the repair or note number, the customer, or
// an item's model or serial.
export async function searchRepairs(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: RepairSummary[]; total: number }>("/repairs", { params: { limit: 250, ...params } })

  return data
}

// How many there are in all (not deleted), for "120 of 1,318 …".
export async function fetchRepairCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/repairs", { params: { limit: 1 } })

  return data.total
}

// The rows of the repairs a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchRepairsByIds(ids: number[]): Promise<RepairSummary[]> {
  const { data } = await http.get<RepairSummary[]>("/repairs/by-ids", { params: { ids: ids.join(",") } })

  return data
}

// The users a repair can be done by (Admin → Dropdowns, "Technician on repair received notes").
export async function fetchRepairTechnicians(): Promise<SalesManager[]> {
  const { data } = await http.get<SalesManager[]>("/repairs/technicians")

  return data
}

// The list's window (see fetchRepairs), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useRepairs() {
  return useQuery({
    queryKey: ["repairs", "list"],
    queryFn: async () => mergeRows(await fetchRepairs(), await fetchRecentRepairs(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useRepairSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["repairs", "search", q, filters],
    queryFn: () => searchRepairs({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useRepairCount() {
  return useQuery({ queryKey: ["repairs", "count"], queryFn: fetchRepairCount })
}

export function useRepair(id: string) {
  return useQuery({ queryKey: ["repairs", "detail", id], queryFn: () => fetchRepair(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateRepair(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewRepair) => createRepair(body, requestKey),
    onSuccess: (repair) => {
      queryClient.setQueryData<RepairSummary[]>(["repairs", "list"], (list) => list && mergeRows(list, [repair], madeSinceWindow))
      // The note now has its repair.
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Created repair ${repair.repairNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not create the repair: ${error.message}`)
    },
  })
}

export function useUpdateRepair() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateRepair,
    onSuccess: (repair) => {
      queryClient.setQueryData<RepairSummary[]>(["repairs", "list"], (list) => list && mergeRows(list, [repair], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`Saved repair ${repair.repairNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the repair: ${error.message}`)
    },
  })
}

export function useCompleteRepair() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: completeRepair,
    onSuccess: (repair) => {
      queryClient.setQueryData<RepairSummary[]>(["repairs", "list"], (list) => list && mergeRows(list, [repair], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Completed repair ${repair.repairNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not complete the repair: ${error.message}`)
    },
  })
}

export function useReopenRepair() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: reopenRepair,
    onSuccess: (repair) => {
      queryClient.setQueryData<RepairSummary[]>(["repairs", "list"], (list) => list && mergeRows(list, [repair], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Reopened repair ${repair.repairNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not reopen the repair: ${error.message}`)
    },
  })
}

// The scan page reports each scan's result itself (beep and message), so no toast here.
export function useScanRepairSerial() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: scanRepairSerial,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] }),
  })
}

export function useReleaseRepairSerial() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: releaseRepairSerial,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] }),
    onError: (error) => {
      toast.error(`Could not take the unit off: ${error.message}`)
    },
  })
}

export function useRepairTechnicians() {
  return useQuery({ queryKey: ["repairs", "technicians"], queryFn: fetchRepairTechnicians, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}
