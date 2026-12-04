import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Search } from 'lucide-react'
import SellerNav, { NotApprovedPanel, errorMessage, isNotApproved } from '@/components/seller/SellerNav'
import { Breadcrumbs, ErrorState, PageLoader, ProductImage } from '@/components/ui'
import { ReturnDetailView, ReturnStatusBadge } from '@/components/orders/FulfilmentUi'
import { returnsService } from '@/services/fulfilmentService'
import type { PagedResult } from '@/lib/apiClient'
import { reasonLabel, type ReturnDetail, type ReturnListItem } from '@/types/fulfilment'
import { formatDateTime } from '@/lib/format'
import { formatPrice2 } from '@/pages/store/CartPage'

export const RETURN_TABS = [
  { key: 'review', label: 'To review', statuses: 'requested' },
  { key: 'progress', label: 'In progress', statuses: 'approved,pickupScheduled,pickedUp,received,replacementShipped' },
  { key: 'closed', label: 'Closed', statuses: 'refunded,completed,rejected,cancelled' },
  { key: 'all', label: 'All', statuses: undefined },
] as const

/** Returns list shared by the seller panel and the admin (scope decides the API and the links). */
export function ReturnsList({ scope }: { scope: 'seller' | 'admin' }) {
  const [tab, setTab] = useState<(typeof RETURN_TABS)[number]['key']>('review')
  const [page, setPage] = useState<PagedResult<ReturnListItem> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<string>()
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const statuses = RETURN_TABS.find((t) => t.key === tab)?.statuses
      setPage(await returnsService(scope).list({ statuses, search: query, pageNumber, pageSize: 20 }))
    } catch (e) {
      setError(e)
    }
  }, [scope, tab, query, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  if (scope === 'seller' && isNotApproved(error)) return <NotApprovedPanel />
  const base = scope === 'seller' ? '/seller/returns' : '/admin/returns'
  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist" aria-label="Return status">
          {RETURN_TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key)
                setPageNumber(1)
              }}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <form
          className="relative lg:ml-auto lg:w-80"
          onSubmit={(e) => {
            e.preventDefault()
            setPageNumber(1)
            setQuery(search.trim() || undefined)
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Return or order number, buyer" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search returns" />
        </form>
      </div>
      {error !== null && <ErrorState message={errorMessage(error, 'Could not load returns.')} onRetry={load} />}
      {!page && error === null && <PageLoader label="Loading returns…" />}
      {page && (
        <div className="card divide-y divide-slate-100">
          {page.items.length === 0 && <p className="p-10 text-center text-sm text-slate-500">No returns here.</p>}
          {page.items.map((r) => (
            <Link key={r.returnNumber} to={`${base}/${r.returnNumber}`} className="flex flex-wrap items-center gap-4 p-4 hover:bg-slate-50">
              <ProductImage src={r.firstItemImageUrl} alt="" className="h-12 w-12 rounded-lg" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-navy-900">
                  {r.returnNumber} · {r.firstItemName}
                </p>
                <p className="text-xs text-slate-500">
                  {r.type === 'return' ? 'Return' : 'Exchange'} · {reasonLabel(r.reasonCode)} · {r.buyerName} · {r.city} {r.pincode} · {formatDateTime(r.requestedAt)}
                  {scope === 'admin' && r.sellerName && ` · ${r.sellerName}`}
                </p>
              </div>
              <ReturnStatusBadge status={r.status} />
              <p className="w-24 text-right font-bold">{r.type === 'return' ? formatPrice2(r.refundAmount) : '-'}</p>
            </Link>
          ))}
        </div>
      )}
      {page && page.totalPages > 1 && (
        <div className="mt-4 flex justify-center gap-3">
          <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setPageNumber((n) => n - 1)}>
            Previous
          </button>
          <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setPageNumber((n) => n + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  )
}

/** Seller > Returns: approve or reject, mark pickup and receipt (issues the refund), ship exchange replacements. */
export function SellerReturnsPage() {
  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Seller panel', to: '/seller/dashboard' }, { label: 'Returns' }]} />
      <h1 className="mt-4 mb-6 text-3xl font-extrabold">Returns</h1>
      <SellerNav />
      <ReturnsList scope="seller" />
    </div>
  )
}

export function SellerReturnDetailPage() {
  const { returnNumber = '' } = useParams()
  const [ret, setRet] = useState<ReturnDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setRet(await returnsService('seller').get(returnNumber))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the return.'))
    }
  }, [returnNumber])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8">
      <Link to="/seller/returns" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All returns
      </Link>
      {error && <ErrorState message={error} onRetry={load} />}
      {!ret && !error && <PageLoader label="Loading return…" />}
      {ret && (
        <>
          <h1 className="mt-4 text-3xl font-extrabold">
            {ret.type === 'return' ? 'Return' : 'Exchange'} {ret.returnNumber}
          </h1>
          <p className="mt-1 mb-6 text-sm text-slate-500">
            Order{' '}
            <Link to={`/seller/orders/${ret.subOrderNumber}`} className="font-semibold text-navy-700 hover:underline">
              {ret.subOrderNumber}
            </Link>{' '}
            · {ret.buyerName} · requested {formatDateTime(ret.requestedAt)}
          </p>
          <ReturnDetailView ret={ret} scope="seller" onChanged={(r) => (r ? setRet(r) : void load())} />
        </>
      )}
    </div>
  )
}
