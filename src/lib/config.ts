/** Runtime configuration from Vite env files (.env.development, .env.production). */
export const config = {
  /** Base URL of the VIENTO API including the version prefix: "/api/v1" (dev proxy) or an absolute URL. */
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/+$/, ''),
  /** Request timeout in milliseconds. */
  apiTimeoutMs: Number(import.meta.env.VITE_API_TIMEOUT_MS ?? 30000),
} as const
