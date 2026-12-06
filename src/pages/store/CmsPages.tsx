import { useEffect, useState } from 'react'
import { NavLink, useParams } from 'react-router-dom'
import { Breadcrumbs, ErrorState, PageLoader } from '@/components/ui'
import Markdown from '@/components/content/Markdown'
import { isApiError } from '@/lib/apiError'
import { cn } from '@/lib/format'
import { contentService } from '@/services/contentService'
import type { CmsPage, PageGroup } from '@/types/content'
import { NotFoundPage } from './MiscPages'

/* ======================================================================
   Static pages from the CMS (/admin/pages): About, policies (/policies/:slug), FAQ and any other page (/pages/:slug).
   ====================================================================== */

type PageState = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ready'; page: CmsPage }

/** Loads a published page by slug. */
export function useCmsPage(slug: string) {
  const [state, setState] = useState<PageState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    contentService
      .page(slug)
      .then((page) => !cancelled && setState({ status: 'ready', page }))
      .catch((e: unknown) => {
        if (cancelled) return
        if (isApiError(e) && e.status === 404) setState({ status: 'missing' })
        else setState({ status: 'error', message: e instanceof Error ? e.message : 'The page could not be loaded.' })
      })
    return () => {
      cancelled = true
    }
  }, [slug, attempt])
  return { state, retry: () => setAttempt((a) => a + 1) }
}

/** Published pages of a group (for side menus). */
export function useCmsPages(group: PageGroup) {
  const [pages, setPages] = useState<CmsPage[]>([])
  useEffect(() => {
    let cancelled = false
    contentService
      .pages(group)
      .then((p) => !cancelled && setPages(p))
      .catch(() => !cancelled && setPages([]))
    return () => {
      cancelled = true
    }
  }, [group])
  return pages
}

/** Sets the browser tab title and meta description while the page is shown. */
function usePageMeta(page: CmsPage | null) {
  useEffect(() => {
    if (!page) return
    const previous = document.title
    document.title = `${page.title} | VIENTo`
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const previousDescription = meta?.content
    if (meta && page.metaDescription) meta.content = page.metaDescription
    return () => {
      document.title = previous
      if (meta && previousDescription !== undefined) meta.content = previousDescription
    }
  }, [page])
}

function PageBody({ state, retry, children }: { state: PageState; retry: () => void; children: (page: CmsPage) => React.ReactNode }) {
  const page = state.status === 'ready' ? state.page : null
  usePageMeta(page)
  if (state.status === 'loading') return <PageLoader label="Loading…" />
  if (state.status === 'missing') return <NotFoundPage />
  if (state.status === 'error')
    return (
      <div className="container-page py-16">
        <ErrorState message={state.message} onRetry={retry} />
      </div>
    )
  return <>{children(state.page)}</>
}

/** Page heading + Markdown body. FAQ-style pages (help group) show their ### questions as expandable items. */
export function CmsArticle({ page, className }: { page: CmsPage; className?: string }) {
  return (
    <article className={className}>
      <h1 className="text-3xl font-extrabold">{page.title}</h1>
      {page.updatedAt && <p className="mt-1 text-xs text-slate-400">Last updated {new Date(page.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
      <Markdown source={page.body} faq={page.pageGroup === 'help'} className="mt-6 max-w-3xl" />
    </article>
  )
}

/* ---------- /about ---------- */
export function AboutPage() {
  const { state, retry } = useCmsPage('about')
  return (
    <PageBody state={state} retry={retry}>
      {(page) => (
        <div className="container-page py-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: page.title }]} />
          <CmsArticle page={page} className="mt-8" />
        </div>
      )}
    </PageBody>
  )
}

/* ---------- /policies/:slug ---------- */
export function PolicyPage() {
  const { slug = '' } = useParams()
  const { state, retry } = useCmsPage(slug)
  const policies = useCmsPages('policy')
  return (
    <PageBody state={state} retry={retry}>
      {(page) => (
        <div className="container-page py-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: page.title }]} />
          <div className="mt-8 grid gap-10 lg:grid-cols-4">
            <nav aria-label="Policies" className="lg:col-span-1">
              <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
                {policies.map((p) => (
                  <li key={p.slug}>
                    <NavLink
                      to={`/policies/${p.slug}`}
                      className={({ isActive }) => cn('block rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
                    >
                      {p.title}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
            <CmsArticle page={page} className="lg:col-span-3" />
          </div>
        </div>
      )}
    </PageBody>
  )
}

/* ---------- /pages/:slug (FAQ and any page the admin adds) ---------- */
export function CmsPageRoute() {
  const { slug = '' } = useParams()
  const { state, retry } = useCmsPage(slug)
  return (
    <PageBody state={state} retry={retry}>
      {(page) => (
        <div className="container-page py-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: page.title }]} />
          <CmsArticle page={page} className="mt-8" />
        </div>
      )}
    </PageBody>
  )
}
