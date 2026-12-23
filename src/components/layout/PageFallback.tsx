import { Suspense, type ReactNode } from 'react'

/** Phase 8: shown for a moment while a page's code is downloaded (pages are split into separate files). */
export function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-500" aria-hidden />
      <span className="sr-only">Loading…</span>
    </div>
  )
}

/** Wraps lazily loaded pages; the header, footer and menus stay on screen while the page loads. */
export function PageSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageFallback />}>{children}</Suspense>
}
