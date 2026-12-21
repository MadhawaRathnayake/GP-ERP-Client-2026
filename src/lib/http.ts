import axios, { isAxiosError } from "axios"

export const http = axios.create({
  baseURL: (import.meta.env.VITE_API_URL as string | undefined) || "/api/v1",
  // Sends the httpOnly `sid` session cookie (the API is on another port/origin).
  withCredentials: true,
})

// Full URL of an API path, for browser APIs that don't go through axios (EventSource).
export function apiUrl(path: string): string {
  return new URL(`${http.defaults.baseURL ?? ""}${path}`, window.location.origin).href
}

// Every failed request rejects with this, so `error.message` is the server's user-safe message.
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown
  readonly requestId: string | undefined
  // The request's path, e.g. "/auth/me".
  readonly requestPath: string | undefined

  constructor(
    status: number,
    code: string,
    message: string,
    options: { details?: unknown; requestId?: string; requestPath?: string } = {},
  ) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.code = code
    this.details = options.details
    this.requestId = options.requestId
    this.requestPath = options.requestPath
  }
}

interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: unknown; requestId?: string }
}

http.interceptors.response.use(undefined, (error: unknown) => {
  if (!isAxiosError<ApiErrorBody>(error)) return Promise.reject(error)
  const requestPath = error.config?.url
  if (!error.response) {
    return Promise.reject(new ApiError(0, "NETWORK_ERROR", "Cannot reach the server", { requestPath }))
  }
  const body = error.response.data?.error
  // The frontend called an endpoint that does not exist: a bug here, not something the user did.
  if (body?.code === "ROUTE_NOT_FOUND") console.error(`API route not found: ${error.config?.method?.toUpperCase()} ${requestPath}`)
  return Promise.reject(
    new ApiError(
      error.response.status,
      body?.code ?? "UNKNOWN",
      body?.message ?? error.message,
      { details: body?.details, requestId: body?.requestId, requestPath },
    ),
  )
})

// A master-data list's sync (GET /customers/sync, /suppliers/sync, /products/sync): every live row in one request.
// syncedAt is the server's time of it.
export interface SyncResult<T> {
  rows: T[]
  syncedAt: string
}

// The API caps `limit` at 100.
const PAGE_LIMIT = 100

// Reads every page of a paginated list ({ data, total }) so DataGrid can search, sort and page all rows in the browser.
// `params` narrows the list first (a document list's window: `{ since }`).
export async function fetchAll<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const fetchPage = async (page: number) =>
    (await http.get<{ data: T[]; total: number }>(path, { params: { ...params, page, limit: PAGE_LIMIT } })).data
  const first = await fetchPage(1)
  const pageCount = Math.ceil(first.total / PAGE_LIMIT)
  const rest = await Promise.all(Array.from({ length: Math.max(pageCount - 1, 0) }, (_, index) => fetchPage(index + 2)))
  return [first, ...rest].flatMap((page) => page.data)
}

// The Idempotency-Key of one open create form (a UUID v4). crypto.randomUUID exists only on https and localhost, so
// over plain http on the LAN the key is built from crypto.getRandomValues, which works everywhere.
export function newRequestKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()

  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
