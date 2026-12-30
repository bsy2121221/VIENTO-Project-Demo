import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, FileSearch, RotateCcw } from 'lucide-react'
import { Breadcrumbs, EmptyState, ErrorState, PageLoader, ProductImage } from '@/components/ui'
import { ReturnDetailView, ReturnStatusBadge } from '@/components/orders/FulfilmentUi'
import { buyerFulfilmentService } from '@/services/fulfilmentService'
import type { PagedResult } from '@/lib/apiClient'
import type { ReturnDetail, ReturnListItem } from '@/types/fulfilment'
import { formatDate } from '@/lib/format'
import { isApiError } from '@/lib/apiError'
import { formatPrice2 } from './CartPage'

/** My returns: every return and exchange request, newest first. */
export function MyReturnsPage() {
  const [page, setPage] = useState<PagedResult<ReturnListItem> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await buyerFulfilmentService.listReturns({ pageNumber, pageSize: 10 }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your returns.')
    }
  }, [pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My orders', to: '/orders' }, { label: 'My returns' }]} />
      <h1 className="mt-4 text-3xl font-extrabold">My returns</h1>
      <p className="mt-1 text-sm text-slate-600">Start a return or exchange from the order page, within the return window shown on each item.</p>
      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading your returns…" />}
      {page && page.items.length === 0 && (
        <div className="card mt-8">
          <EmptyState
            icon={<RotateCcw className="h-8 w-8" />}
            title="No returns"
            description="Return and exchange requests you make will appear here."
            action={
              <Link to="/orders" className="btn btn-primary">
                My orders
              </Link>
            }
          />
        </div>
      )}
      {page && page.items.length > 0 && (
        <ul className="mt-8 space-y-4">
          {page.items.map((r) => (
            <li key={r.returnNumber}>
              <Link to={`/returns/${r.returnNumber}`} className="card flex flex-wrap items-center gap-4 p-5 transition hover:border-slate-300 hover:shadow-md">
                <ProductImage src={r.firstItemImageUrl} alt="" className="h-16 w-16 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-navy-900">{r.firstItemName}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {r.returnNumber} · {r.type === 'return' ? 'Return' : 'Exchange'} · {formatDate(r.requestedAt)} · {r.itemCount} item{r.itemCount === 1 ? '' : 's'}
                  </p>
                  <div className="mt-2">
                    <ReturnStatusBadge status={r.status} />
                  </div>
                </div>
                {r.type === 'return' && <p className="font-display text-lg font-extrabold text-navy-900">{formatPrice2(r.netRefundAmount ?? r.refundAmount)}</p>}
                <ArrowRight className="h-5 w-5 text-slate-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {page && page.totalPages > 1 && (
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setPageNumber((n) => n - 1)}>
            Previous
          </button>
          <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setPageNumber((n) => n + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}

export function ReturnDetailPage() {
  const { returnNumber = '' } = useParams()
  const [ret, setRet] = useState<ReturnDetail | null>(null)
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setRet(await buyerFulfilmentService.getReturn(returnNumber))
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : 'Could not load the return.', notFound: isApiError(e) && e.status === 404 })
    }
  }, [returnNumber])

  useEffect(() => {
    void load()
  }, [load])

  if (error?.notFound)
    return (
      <div className="container-page py-16">
        <EmptyState icon={<FileSearch className="h-8 w-8" />} title="Return not found" description="This return is not in your account." action={<Link to="/returns" className="btn btn-primary">My returns</Link>} />
      </div>
    )
  if (error) return <ErrorState message={error.message} onRetry={load} />
  if (!ret) return <PageLoader label="Loading return…" />

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My returns', to: '/returns' }, { label: ret.returnNumber }]} />
      <div className="mt-4 mb-6">
        <h1 className="text-3xl font-extrabold">{ret.type === 'return' ? 'Return' : 'Exchange'} {ret.returnNumber}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Order{' '}
          <Link to={`/orders/${ret.orderNumber}`} className="font-semibold text-navy-700 hover:underline">
            {ret.orderNumber}
          </Link>{' '}
          · sold by {ret.sellerName} · requested {formatDate(ret.requestedAt)}
        </p>
      </div>
      <ReturnDetailView ret={ret} scope="buyer" onChanged={(r) => (r ? setRet(r) : void load())} />
    </div>
  )
}
