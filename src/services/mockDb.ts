// What is left of the browser demo store: the shared ApiError and a latency helper used by the static contact form.
// Orders, checkout and payments are served by the VIENTO API since Phase 4.
import { ApiError } from '@/lib/apiError'
export { ApiError }

/** Simulates network latency so loading states behave like a real API. */
export const latency = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms))
