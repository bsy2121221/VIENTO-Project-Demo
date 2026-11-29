/**
 * Error thrown by every service call. For API calls it is built from the server's ProblemDetails response,
 * so `code` is the stable business code (e.g. "Identity.OtpExpired") and `correlationId` matches the API logs.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly correlationId?: string
  /** Field-level validation messages, keyed by field name (camelCase), from a 400 response. */
  readonly fieldErrors?: Record<string, string[]>

  constructor(
    message: string,
    status = 400,
    details: { code?: string; correlationId?: string; fieldErrors?: Record<string, string[]> } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = details.code
    this.correlationId = details.correlationId
    this.fieldErrors = details.fieldErrors
  }

  /** First validation message for a form field, if any. */
  fieldError(field: string): string | undefined {
    if (!this.fieldErrors) return undefined
    const key = Object.keys(this.fieldErrors).find((k) => k.toLowerCase() === field.toLowerCase())
    return key ? this.fieldErrors[key]?.[0] : undefined
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError
