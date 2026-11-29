import { ApiError } from './apiError'
import { config } from './config'
import { tokenStore, type SessionUser } from './tokenStore'

/**
 * The single HTTP client for the VIENTO API. Every service file calls the API through this.
 *
 * - Sends the in-memory access token as `Authorization: Bearer ...`.
 * - Sends cookies (`credentials: 'include'`) so the httpOnly refresh-token cookie reaches /auth/refresh.
 * - On a 401 it refreshes the session once and retries the request.
 * - Turns ProblemDetails error responses into `ApiError` (message, status, code, correlationId, fieldErrors).
 */

type Query = Record<string, string | number | boolean | null | undefined | readonly (string | number)[]>

export interface RequestOptions {
  query?: Query
  /** JSON-serialisable body, or FormData for file uploads. */
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  /** Set false for endpoints that must not trigger a refresh-and-retry (login, OTP, refresh itself). */
  retryOn401?: boolean
}

interface ProblemDetails {
  title?: string
  detail?: string
  status?: number
  code?: string
  correlationId?: string
  errors?: Record<string, string[]>
}

/** Body of every successful sign-in and refresh (AuthResponse in the API). */
export interface AuthResponse {
  accessToken: string
  expiresAtUtc: string
  user: SessionUser
}

/** Endpoint that exchanges the refresh cookie for a new access token. Implemented in Phase 1 (Identity). */
const REFRESH_PATH = '/auth/refresh'

let refreshInFlight: Promise<boolean> | null = null

const buildUrl = (path: string, query?: Query) => {
  const url = new URL(config.apiBaseUrl + (path.startsWith('/') ? path : `/${path}`), window.location.origin)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      if (Array.isArray(value)) value.forEach((v) => url.searchParams.append(key, String(v)))
      else url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

const toApiError = async (response: Response): Promise<ApiError> => {
  const correlationId = response.headers.get('X-Correlation-ID') ?? undefined
  let problem: ProblemDetails = {}
  try {
    const type = response.headers.get('Content-Type') ?? ''
    if (type.includes('json')) problem = (await response.json()) as ProblemDetails
  } catch {
    /* body was not JSON */
  }

  const fieldErrors = problem.errors
    ? Object.fromEntries(Object.entries(problem.errors).map(([k, v]) => [k.charAt(0).toLowerCase() + k.slice(1), v]))
    : undefined

  const fallback =
    response.status === 401
      ? 'Please sign in to continue.'
      : response.status === 403
        ? 'You do not have permission to do this.'
        : response.status === 429
          ? 'Too many requests. Please wait a moment and try again.'
          : response.status >= 500
            ? 'Something went wrong on our side. Please try again.'
            : 'The request could not be completed.'

  // For validation errors, show the first field message if the summary is generic.
  const firstField = fieldErrors ? Object.values(fieldErrors)[0]?.[0] : undefined
  const message = problem.code === 'Common.Validation' && firstField ? firstField : (problem.detail ?? problem.title ?? fallback)

  return new ApiError(message, response.status, {
    code: problem.code,
    correlationId: problem.correlationId ?? correlationId,
    fieldErrors,
  })
}

async function send(method: string, path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`

  let body: BodyInit | undefined
  if (options.body instanceof FormData) body = options.body
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  const timeout = AbortSignal.timeout(config.apiTimeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout

  try {
    return await fetch(buildUrl(path, options.query), { method, headers, body, signal, credentials: 'include' })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError' && options.signal?.aborted) throw e
    if (e instanceof DOMException && e.name === 'TimeoutError')
      throw new ApiError('The server took too long to respond. Please try again.', 0, { code: 'Network.Timeout' })
    throw new ApiError('Cannot reach the server. Check your internet connection.', 0, { code: 'Network.Offline' })
  }
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(method, path, options)

  if (response.status === 401 && options.retryOn401 !== false && (await apiClient.refreshSession())) {
    response = await send(method, path, options)
  }

  if (!response.ok) {
    // A 401 on a normal call (after a failed refresh) means the session is over. Login endpoints opt out.
    if (response.status === 401 && options.retryOn401 !== false) tokenStore.clear()
    throw await toApiError(response)
  }

  if (response.status === 204) return undefined as T
  const type = response.headers.get('Content-Type') ?? ''
  return (type.includes('json') ? await response.json() : await response.text()) as T
}

export const apiClient = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PATCH', path, { ...options, body }),
  delete: <T = void>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options),

  /** Downloads a file (e.g. a private KYC document) with the access token, as a Blob. */
  async getBlob(path: string, options: Omit<RequestOptions, 'body'> = {}): Promise<Blob> {
    let response = await send('GET', path, options)
    if (response.status === 401 && (await apiClient.refreshSession())) response = await send('GET', path, options)
    if (!response.ok) throw await toApiError(response)
    return response.blob()
  },

  /**
   * Gets a new access token using the refresh cookie. Concurrent callers share one request.
   * Returns false if there is no valid session (the user must sign in again).
   */
  refreshSession(): Promise<boolean> {
    refreshInFlight ??= (async () => {
      try {
        const response = await send('POST', REFRESH_PATH, { retryOn401: false })
        // 204 = no refresh cookie (never signed in); 401 = cookie expired or revoked.
        if (!response.ok || response.status === 204) {
          tokenStore.clear()
          return false
        }
        const data = (await response.json()) as AuthResponse
        tokenStore.setSession(data.accessToken, data.expiresAtUtc, data.user)
        return true
      } catch {
        // Network error: keep the user signed out for now but do not treat it as a hard logout.
        if (tokenStore.snapshot().status === 'loading') tokenStore.clear()
        return false
      } finally {
        refreshInFlight = null
      }
    })()
    return refreshInFlight
  },
}

/** Standard paged list shape returned by every list endpoint (matches PagedResult<T> in the API). */
export interface PagedResult<T> {
  items: T[]
  totalCount: number
  pageNumber: number
  pageSize: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}
