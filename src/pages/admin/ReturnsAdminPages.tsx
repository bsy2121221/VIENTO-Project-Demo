import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Search } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { RefundStatusBadge, ReturnDetailView } from '@/components/orders/FulfilmentUi'
import { errorMessage } from '@/components/seller/SellerNav'
import { ReturnsList } from '@/pages/seller/SellerReturnsPages'
import { useToast } from '@/context/ToastContext'
import { adminFulfilmentService, returnsService } from '@/services/fulfilmentService'
import type { PagedResult } from '@/lib/apiClient'
import { REFUND_METHOD_LABELS, type PaidNotPlaced, type Refund, type RefundListParams, type ReturnDetail } from '@/types/fulfilment'
import { formatDateTime } from '@/lib/format'
import { formatPrice2 } from '@/pages/store/CartPage'

/** Admin > Returns (needs returns.manage): every return, with the same actions as the seller. */
export function ReturnsAdminPage() {
  return (
    <>
      <AdminPageHeader title="Returns" description="Return and exchange requests from all sellers. Approve, reject or settle them when a seller does not act." />
      <ReturnsList scope="admin" />
    </>
  )
}

export function ReturnDetailAdminPage() {
  const { returnNumber = '' } = useParams()
  const [ret, setRet] = useState<ReturnDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setRet(await returnsService('admin').get(returnNumber))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the return.'))
    }
  }, [returnNumber])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!ret) return <PageLoader label="Loading return…" />
  return (
    <>
      <Link to="/admin/returns" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All returns
      </Link>
      <AdminPageHeader
        title={`${ret.type === 'return' ? 'Return' : 'Exchange'} ${ret.returnNumber}`}
        description={`Order ${ret.orderNumber} · ${ret.sellerName} · ${ret.buyerName} (${ret.buyerMobile ?? ''}) · requested ${formatDateTime(ret.requestedAt)}`}
      />
      <ReturnDetailView ret={ret} scope="admin" onChanged={(r) => (r ? setRet(r) : void load())} />
    </>
  )
}

/**
 * Admin > Refunds (needs returns.manage). Gateway refunds complete by themselves (retry a failed one here);
 * cash-on-delivery refunds are paid by bank transfer: view the account, transfer, then record the UTR.
 */
export function RefundsAdminPage() {
  const toast = useToast()
  const [params, setParams] = useState<RefundListParams>({ pageNumber: 1, pageSize: 20 })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<PagedResult<Refund> | null>(null)
  const [stuck, setStuck] = useState<PaidNotPlaced[]>([])
  const [error, setError] = useState<string | null>(null)
  const [paying, setPaying] = useState<Refund | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [refunds, paidNotPlaced] = await Promise.all([adminFulfilmentService.refunds(params), adminFulfilmentService.paidNotPlaced()])
      setPage(refunds)
      setStuck(paidNotPlaced)
    } catch (e) {
      setError(errorMessage(e, 'Could not load refunds.'))
    }
  }, [params])

  useEffect(() => {
    void load()
  }, [load])

  const set = (patch: Partial<RefundListParams>) => setParams((p) => ({ ...p, pageNumber: 1, ...patch }))

  const act = async (key: string, work: () => Promise<unknown>, done: string) => {
    setBusy(key)
    try {
      await work()
      toast.success(done)
      await load()
    } catch (e) {
      toast.error('Not done', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <AdminPageHeader title="Refunds" description="Money going back to buyers. Bank transfers (cash on delivery orders) need you to pay and record the UTR." />

      {stuck.length > 0 && (
        <div className="card mb-4 border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="font-bold text-amber-900">Payments received without an order</p>
          <p className="text-xs text-amber-800">The buyer paid but the order could not be placed (e.g. an item sold out during payment). Refund them.</p>
          <ul className="mt-3 space-y-2">
            {stuck.map((p) => (
              <li key={p.intentId} className="flex flex-wrap items-center gap-3 rounded-lg bg-white px-3 py-2">
                <span className="flex-1">
                  <span className="font-semibold">{formatPrice2(p.amount)}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    {p.gatewayPaymentId} · {p.paymentMethodName} · {formatDateTime(p.createdAt)} · {p.problem}
                  </span>
                </span>
                {p.refundNumber ? (
                  <span className="text-xs">
                    {p.refundNumber} {p.refundStatus && <RefundStatusBadge status={p.refundStatus} />}
                  </span>
                ) : (
                  <button className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => void act(p.intentId, () => adminFulfilmentService.refundPayment(p.intentId), 'Refund started')}>
                    {busy === p.intentId && <Spinner className="h-4 w-4" />} Refund
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            set({ search: search.trim() || undefined })
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Refund or order number, UTR" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search refunds" />
        </form>
        <select className="input lg:w-44" value={params.status ?? ''} onChange={(e) => set({ status: (e.target.value || undefined) as RefundListParams['status'] })} aria-label="Status">
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="failed">Failed</option>
          <option value="completed">Completed</option>
        </select>
        <select className="input lg:w-44" value={params.method ?? ''} onChange={(e) => set({ method: (e.target.value || undefined) as RefundListParams['method'] })} aria-label="Method">
          <option value="">All methods</option>
          <option value="source">Original payment</option>
          <option value="bankTransfer">Bank transfer</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading refunds…" />}
      {page && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Refund</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {page.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No refunds match.
                  </td>
                </tr>
              )}
              {page.items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900">{r.refundNumber}</p>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(r.createdAt)} · {r.reason}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {r.orderNumber ? (
                      <Link to={`/admin/orders/${r.orderNumber}`} className="text-navy-700 hover:underline">
                        {r.orderNumber}
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-500">No order</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {REFUND_METHOD_LABELS[r.method]}
                    {r.bankAccountLast4 && <span className="block">a/c ••{r.bankAccountLast4} · {r.bankIfsc}</span>}
                    {r.gatewayRefundId && <span className="block">{r.gatewayRefundId}</span>}
                    {r.utrNumber && <span className="block">UTR {r.utrNumber}</span>}
                  </td>
                  <td className="px-4 py-3">
                    <RefundStatusBadge status={r.status} />
                    {r.lastError && <p className="mt-1 max-w-[14rem] text-xs text-red-700">{r.lastError}</p>}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{formatPrice2(r.amount)}</td>
                  <td className="px-4 py-3 text-right">
                    {r.method === 'bankTransfer' && r.status !== 'completed' && (
                      <button className="btn btn-primary btn-sm" onClick={() => setPaying(r)}>
                        Pay
                      </button>
                    )}
                    {r.method === 'source' && (r.status === 'failed' || r.status === 'pending') && (
                      <button className="btn btn-outline btn-sm" disabled={busy !== null} onClick={() => void act(`r${r.id}`, () => adminFulfilmentService.retry(r.id), 'Refund sent again')}>
                        {busy === `r${r.id}` && <Spinner className="h-4 w-4" />} Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {page.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
              <span className="text-slate-500">
                {page.totalCount} refunds · page {page.pageNumber} of {page.totalPages}
              </span>
              <div className="flex gap-2">
                <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setParams((p) => ({ ...p, pageNumber: (p.pageNumber ?? 1) - 1 }))}>
                  Previous
                </button>
                <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setParams((p) => ({ ...p, pageNumber: (p.pageNumber ?? 1) + 1 }))}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {paying && <PayRefundDialog refund={paying} onClose={() => setPaying(null)} onDone={() => void load()} />}
    </>
  )
}

/** Shows the buyer's bank account (logged on the server) and records the UTR of the transfer. */
function PayRefundDialog({ refund, onClose, onDone }: { refund: Refund; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [bank, setBank] = useState<{ holderName: string; accountNumber: string; ifsc: string } | null>(null)
  const [utr, setUtr] = useState('')
  const [busy, setBusy] = useState(false)

  const reveal = async () => {
    try {
      setBank(await adminFulfilmentService.bankDetails(refund.id))
    } catch (e) {
      toast.error('Could not load the account', errorMessage(e, 'Please try again.'))
    }
  }

  const save = async () => {
    setBusy(true)
    try {
      await adminFulfilmentService.markPaid(refund.id, utr.trim())
      toast.success('Refund completed', 'The buyer has been told.')
      onDone()
      onClose()
    } catch (e) {
      toast.error('Not saved', errorMessage(e, 'Please check the UTR.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={`Pay refund ${refund.refundNumber}`}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Close
          </button>
          <button className="btn btn-primary" disabled={busy || utr.trim().length < 6} onClick={() => void save()}>
            {busy && <Spinner className="h-4 w-4" />} Mark paid
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        Transfer <span className="font-bold text-navy-900">{formatPrice2(refund.amount)}</span> for order {refund.orderNumber}, then record the bank reference (UTR).
      </p>
      <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
        {bank ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-slate-500">Name</dt>
            <dd className="font-semibold">{bank.holderName}</dd>
            <dt className="text-slate-500">Account</dt>
            <dd className="font-mono font-semibold">{bank.accountNumber}</dd>
            <dt className="text-slate-500">IFSC</dt>
            <dd className="font-mono font-semibold">{bank.ifsc}</dd>
          </dl>
        ) : (
          <button className="btn btn-outline btn-sm" onClick={() => void reveal()}>
            Show bank account (a/c ••{refund.bankAccountLast4})
          </button>
        )}
      </div>
      <div className="mt-4">
        <Field label="UTR / bank reference" htmlFor="refund-utr">
          <input id="refund-utr" className="input uppercase" maxLength={40} value={utr} onChange={(e) => setUtr(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
