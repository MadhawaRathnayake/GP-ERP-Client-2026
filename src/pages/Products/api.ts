import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { loadSavedList } from "@/app/browserStore"
import { mergeRows } from "@/app/liveList"
import { http } from "@/lib/http"
import { pick } from "@/lib/utils"
import { withLatestStock, withLatestStockList } from "./stock"
import { productRowFields, type NewProduct, type Product, type ProductRow, type ProductUpdate, type StockAdjustment, type StockAdjustmentPage, type StockAdjustmentQuery, type StockAdjustmentResult, type StockLevel, type StockMovementPage } from "./types"

// Every active product as a list row, so the grid can search, sort and page them in the browser. The copy saved in the
// browser plus what changed since, or every row in one request (app/browserStore.ts).
export function fetchProducts(): Promise<ProductRow[]> {
  return loadSavedList<ProductRow>("products", "/products/sync", productRowFields)
}

export async function fetchProduct(id: string): Promise<Product> {
  const { data } = await http.get<Product>(`/products/${id}`)
  return data
}

export async function createProduct(newProduct: NewProduct): Promise<Product> {
  const { data } = await http.post<Product>("/products", newProduct)
  return data
}

export async function updateProduct({ id, ...changes }: ProductUpdate): Promise<Product> {
  const { data } = await http.patch<Product>(`/products/${id}`, changes)
  return data
}

// Soft delete: the server sets isDeleted = true. `updateProduct({ id, isDeleted: false })` restores it.
export async function deleteProduct(id: string): Promise<void> {
  await http.delete(`/products/${id}`)
}

export async function adjustStock({ id, ...adjustment }: StockAdjustment): Promise<StockAdjustmentResult> {
  const { data } = await http.post<StockAdjustmentResult>(`/products/${id}/stock-adjustments`, adjustment)
  return data
}

export async function fetchPendingStockAdjustments(productId: string): Promise<StockAdjustmentPage> {
  const { data } = await http.get<StockAdjustmentPage>("/products/stock-adjustments", {
    params: { productId, status: "pending", limit: 50 },
  })
  return data
}

export async function fetchStockAdjustments(query: StockAdjustmentQuery): Promise<StockAdjustmentPage> {
  const { data } = await http.get<StockAdjustmentPage>("/products/stock-adjustments", { params: query })
  return data
}

export async function fetchStockAdjustment(id: number): Promise<StockAdjustmentResult> {
  const { data } = await http.get<StockAdjustmentResult>(`/products/stock-adjustments/${id}`)
  return data
}

type Decision = { id: number; action: "approve" | "cancel" } | { id: number; action: "reject"; reason: string }

export async function decideStockAdjustment(decision: Decision): Promise<StockAdjustmentResult> {
  const body = decision.action === "reject" ? { reason: decision.reason } : undefined
  const { data } = await http.post<StockAdjustmentResult>(`/products/stock-adjustments/${decision.id}/${decision.action}`, body)
  return data
}

// Current stock of every active product; app/liveStock.ts reloads it whenever live updates may have been missed.
// The rows of the products a live event named (at most 100), deleted ones included, with the newest stock heard. Not
// cached by the server, so never older than the event.
export async function fetchProductsByIds(ids: string[]): Promise<ProductRow[]> {
  const { data } = await http.get<ProductRow[]>("/products/by-ids", { params: { ids: ids.join(",") } })
  return withLatestStockList(data)
}

export async function fetchStockLevels(): Promise<StockLevel[]> {
  const { data } = await http.get<StockLevel[]>("/stock")
  return data
}

export async function fetchStockMovements(productId: string, page: number, limit: number): Promise<StockMovementPage> {
  const { data } = await http.get<StockMovementPage>("/stock/movements", { params: { productId, page, limit } })
  return data
}

// The storage server can't limit the size, so the browser checks it.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

// Gets a signed upload URL, PUTs the file straight to storage, and returns the public URL to save as imageUrl.
export async function uploadProductImage(file: File): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The image must be 5 MB or smaller")
  const { data } = await http.post<{ uploadUrl: string; publicUrl: string }>("/products/image-upload-url", {
    contentType: file.type,
  })
  // Plain fetch: the storage URL is not our API, so no session cookie or API error handling.
  const response = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file })
  if (!response.ok) throw new Error(`Upload failed (${response.status})`)
  return data.publicUrl
}

// Product responses take the newest stock already heard live (./stock.ts): a response that was on its way while stock
// changed must not bring the old numbers back.
// A saved product as the list holds it: its row fields (never cost), with the newest stock heard.
const listRow = (product: Product): ProductRow => withLatestStock(pick(product, productRowFields))

// Loaded once per session, starting at sign-in (app/masterData.ts): its stock stays current through live stock
// (app/liveStock.ts), the rest through live products (./live.ts).
export const productsQuery = queryOptions({
  queryKey: ["products", "list"],
  queryFn: async () => withLatestStockList(await fetchProducts()),
  staleTime: Infinity,
  gcTime: Infinity,
})

export function useProducts() {
  return useQuery(productsQuery)
}

export function useProduct(id: string) {
  return useQuery({ queryKey: ["products", "detail", id], queryFn: async () => withLatestStock(await fetchProduct(id)) })
}

export function useCreateProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createProduct,
    onSuccess: (product) => {
      queryClient.setQueryData<ProductRow[]>(["products", "list"], (list) => list && mergeRows(list, [listRow(product)]))
      void queryClient.invalidateQueries({ queryKey: ["products", "detail"] })
      toast.success(`Created ${product.sku}`)
    },
    onError: (error) => {
      toast.error(`Could not create product: ${error.message}`)
    },
  })
}

export function useUpdateProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateProduct,
    onSuccess: (product) => {
      queryClient.setQueryData<ProductRow[]>(["products", "list"], (list) => list && mergeRows(list, [listRow(product)]))
      void queryClient.invalidateQueries({ queryKey: ["products", "detail"] })
      toast.success(`Saved ${product.sku}`)
    },
    onError: (error) => {
      toast.error(`Could not save product: ${error.message}`)
    },
  })
}

export function useDeleteProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteProduct,
    onSuccess: (_, id) => {
      queryClient.setQueryData<ProductRow[]>(["products", "list"], (list) => list?.filter((product) => product.id !== id))
      void queryClient.invalidateQueries({ queryKey: ["products", "detail"] })
      toast.success("Deleted the product")
    },
    onError: (error) => {
      toast.error(`Could not delete product: ${error.message}`)
    },
  })
}

export function useAdjustStock() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: adjustStock,
    onSuccess: ({ adjustment, product }) => {
      showAdjustedProduct(queryClient)
      if (adjustment.status === "pending") toast.success("Sent for approval; stock changes once it's approved")
      else toast.success(`${adjustment.product.sku}: ${product.stockAvailable} available`)
    },
    onError: (error) => {
      toast.error(`Could not adjust stock: ${error.message}`)
    },
  })
}

const decisionWords = { approve: "Approved", reject: "Rejected", cancel: "Cancelled" }

// Keyed by the product's stockVersion, so the list reloads when live stock says the product's stock changed.
export function usePendingStockAdjustments(product: Pick<ProductRow, "id" | "stockVersion">, enabled: boolean) {
  return useQuery({
    queryKey: ["products", "stock-adjustments", product.id, product.stockVersion],
    queryFn: () => fetchPendingStockAdjustments(product.id),
    enabled,
  })
}

export function useStockAdjustments(query: StockAdjustmentQuery) {
  return useQuery({
    queryKey: ["products", "stock-adjustments", "list", query],
    queryFn: () => fetchStockAdjustments(query),
    // The old page stays on screen while the next one loads.
    placeholderData: keepPreviousData,
  })
}

export function useStockAdjustment(id: number) {
  return useQuery({
    queryKey: ["products", "stock-adjustments", "detail", id],
    queryFn: () => fetchStockAdjustment(id),
  })
}

export function useDecideStockAdjustment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: decideStockAdjustment,
    onSuccess: (_result, decision) => {
      showAdjustedProduct(queryClient)
      toast.success(`${decisionWords[decision.action]} the stock adjustment`)
    },
    onError: (error) => {
      toast.error(`Could not decide the stock adjustment: ${error.message}`)
    },
  })
}

// The products list's stock follows by itself (live stock).
function showAdjustedProduct(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["products", "detail"] })
  // The product page's pending card, the adjustments list and an open adjustment.
  void queryClient.invalidateQueries({ queryKey: ["products", "stock-adjustments"] })
  void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
}

// Keyed by the product's stockVersion, so the page reloads when live stock says the product's stock changed.
export function useStockMovements(product: Pick<ProductRow, "id" | "stockVersion">, page: number, limit: number) {
  return useQuery({
    queryKey: ["products", "movements", product.id, product.stockVersion, page, limit],
    queryFn: () => fetchStockMovements(product.id, page, limit),
    placeholderData: keepPreviousData,
  })
}

export function useUploadProductImage() {
  return useMutation({
    mutationFn: uploadProductImage,
    onError: (error) => {
      toast.error(`Could not upload image: ${error.message}`)
    },
  })
}
