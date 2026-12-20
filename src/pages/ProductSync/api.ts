import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { http } from "@/lib/http"
import type { SyncAllResult, SyncChange, SyncChangePage, SyncChangeStatus, SyncSummary } from "./types"

export interface SyncChangeFilter {
  status?: SyncChangeStatus
  sku?: string
  page: number
  limit: number
}

export async function fetchSyncSummary(): Promise<SyncSummary> {
  const { data } = await http.get<SyncSummary>("/product-sync/summary")
  return data
}

export async function fetchSyncChanges({ status, sku, page, limit }: SyncChangeFilter): Promise<SyncChangePage> {
  const { data } = await http.get<SyncChangePage>("/product-sync/changes", {
    params: { status, sku: sku || undefined, page, limit },
  })
  return data
}

export async function checkContentful(): Promise<{ found: number }> {
  const { data } = await http.post<{ found: number }>("/product-sync/check", {})
  return data
}

export async function syncChange(id: number): Promise<SyncChange> {
  const { data } = await http.post<SyncChange>(`/product-sync/changes/${id}/sync`)
  return data
}

export async function syncAllChanges(): Promise<SyncAllResult> {
  const { data } = await http.post<SyncAllResult>("/product-sync/changes/sync-all")
  return data
}

// No live event for these yet, so they reload when the window gets focus again.
export function useSyncSummary() {
  return useQuery({ queryKey: ["product-sync", "summary"], queryFn: fetchSyncSummary, refetchOnWindowFocus: true })
}

export function useSyncChanges(filter: SyncChangeFilter) {
  return useQuery({
    queryKey: ["product-sync", "changes", filter],
    queryFn: () => fetchSyncChanges(filter),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  })
}

export function useCheckContentful() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: checkContentful,
    onSuccess: ({ found }) => {
      void queryClient.invalidateQueries({ queryKey: ["product-sync"] })
      toast.success(found === 1 ? "Found 1 change" : `Found ${found} changes`)
    },
    onError: (error) => {
      toast.error(`Could not check Contentful: ${error.message}`)
    },
  })
}

export function useSyncChange() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: syncChange,
    onSuccess: (change) => {
      void queryClient.invalidateQueries({ queryKey: ["product-sync"] })
      toast.success(`Synced ${change.sku}`)
    },
    onError: (error) => {
      // A change someone else synced meanwhile leaves the pending list on reload.
      void queryClient.invalidateQueries({ queryKey: ["product-sync"] })
      toast.error(`Could not sync: ${error.message}`)
    },
  })
}

export function useSyncAllChanges() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: syncAllChanges,
    onSuccess: ({ synced, failed }) => {
      void queryClient.invalidateQueries({ queryKey: ["product-sync"] })
      toast.success(`Synced ${synced}`)
      for (const failure of failed) toast.error(`${failure.sku}: ${failure.message}`)
    },
    onError: (error) => {
      toast.error(`Could not sync all: ${error.message}`)
    },
  })
}
