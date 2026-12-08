import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Hourglass, Landmark, Wallet } from 'lucide-react'
import SellerNav, { errorMessage, isNotApproved, NotApprovedPanel } from '@/components/seller/SellerNav'
import { ErrorState, PageLoader, Spinner } from '@/components/ui'
import {
  DownloadButton,
  LedgerTable,
  money,
  monthToDate,
  Pager,
  PeriodPicker,
  PostingsTable,
  SettlementDetail,
  SettlementStatusBadge,
  type Period,
} from '@/components/finance/FinanceUi'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate, formatDateTime } from '@/lib/format'
import { sellerFinanceService } from '@/services/financeService'
import { LEDGER_TYPE_LABELS, type LedgerEntry, type LedgerEntryType, type Posting, type SellerBalance, type Settlement, type SettlementListItem, type Statement } from '@/types/finance'

/* ======================================================================
   /seller/payments: what VIENTO owes the seller, payouts, ledger, posted
   orders and statements. /seller/payments/:settlementNumber: one payout.
   ====================================================================== */

const TABS = [
  { key: 'payouts', label: 'Payouts' },
  { key: 'orders', label: 'Orders' },
  { key: 'ledger', label: 'Ledger' },
  { key: 'statement', label: 'Statement' },
] as const
type Tab = (typeof TABS)[number]['key']

export function SellerPaymentsPage() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.key === params.get('tab'))?.key ?? 'payouts') as Tab
  const [summary, setSummary] = useState<SellerBalance | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notApproved, setNotApproved] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setSummary(await sellerFinanceService.summary())
    } catch (e) {
      if (isNotApproved(e)) setNotApproved(true)
      else setError(errorMessage(e, 'Could not load your payments.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8 lg:py-10">
      <SellerNav />
      {notApproved ? (
        <NotApprovedPanel />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !summary ? (
        <PageLoader label="Loading your payments…" />
      ) : (
        <>
          <div className="mb-5">
            <h1 className="text-2xl font-extrabold">Payments</h1>
            <p className="mt-1 text-sm text-slate-500">{summary.payoutSchedule}</p>
          </div>
          <BalanceTiles b={summary} />

          <div className="mt-6 mb-4 inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="Payments">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setParams(t.key === 'payouts' ? {} : { tab: t.key }, { replace: true })}
                className={cn('rounded-lg px-4 py-2 text-sm font-semibold', tab === t.key ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'payouts' && <PayoutsTab />}
          {tab === 'orders' && <OrdersTab />}
          {tab === 'ledger' && <LedgerTab />}
          {tab === 'statement' && <StatementTab />}
        </>
      )}
    </div>
  )
}

export function BalanceTiles({ b }: { b: SellerBalance }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="card p-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Wallet className="h-4 w-4" aria-hidden /> Available for next payout
        </p>
        <p className="mt-1.5 font-display text-2xl font-extrabold text-navy-900 tabular-nums">{money(b.available)}</p>
        <p className="mt-1 text-xs text-slate-500">{b.inSettlement > 0 ? `${money(b.inSettlement)} in ${b.pendingSettlementCount} payout(s) being processed` : 'Paid in the next weekly run'}</p>
      </div>
      <div className="card p-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Hourglass className="h-4 w-4" aria-hidden /> On hold
        </p>
        <p className="mt-1.5 font-display text-2xl font-extrabold text-navy-900 tabular-nums">{money(b.onHold)}</p>
        <p className="mt-1 text-xs text-slate-500">{b.nextReleaseAt ? `Next release ${formatDate(b.nextReleaseAt)}` : 'Posted orders still in the holding period'}</p>
      </div>
      <div className="card p-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <CalendarClock className="h-4 w-4" aria-hidden /> Not yet posted
        </p>
        <p className="mt-1.5 font-display text-2xl font-extrabold text-navy-900 tabular-nums">{money(b.awaitingPostingValue)}</p>
        <p className="mt-1 text-xs text-slate-500">
          {b.awaitingPostingOrders} delivered order{b.awaitingPostingOrders === 1 ? '' : 's'} still inside the return window (before commission)
        </p>
      </div>
      <div className="card p-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Landmark className="h-4 w-4" aria-hidden /> Paid to you
        </p>
        <p className="mt-1.5 font-display text-2xl font-extrabold text-navy-900 tabular-nums">{money(b.paidTotal)}</p>
        <p className="mt-1 text-xs text-slate-500">
          {b.lastPaidAt && b.lastPaidAmount !== undefined ? `Last ${money(b.lastPaidAmount)} on ${formatDate(b.lastPaidAt)}` : 'No payouts yet'}
        </p>
      </div>
    </div>
  )
}

function useList<T, P extends { pageNumber?: number }>(fetch: (p: P) => Promise<PagedResult<T>>, initial: P) {
  const [params, setParams] = useState<P>(initial)
  const [page, setPage] = useState<PagedResult<T> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await fetch(params))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the list.'))
    }
  }, [params])
  useEffect(() => {
    void load()
  }, [load])
  return { params, setParams, page, error, load }
}

function PayoutsTab() {
  const { page, error, load, setParams } = useList<SettlementListItem, { pageNumber?: number }>((p) => sellerFinanceService.settlements(p), {})
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!page) return <PageLoader />
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5 font-medium">Payout</th>
              <th className="px-4 py-2.5 font-medium">Period up to</th>
              <th className="px-4 py-2.5 font-medium">Orders</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Bank reference</th>
              <th className="px-4 py-2.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {page.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No payouts yet. Your first payout is created in the weekly run once delivered orders pass the return window and holding period.
                </td>
              </tr>
            )}
            {page.items.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5">
                  <Link to={`/seller/payments/${s.settlementNumber}`} className="font-mono font-semibold text-navy-800 hover:underline">
                    {s.settlementNumber}
                  </Link>
                  <p className="text-xs text-slate-500">Created {formatDate(s.createdAt)}</p>
                </td>
                <td className="px-4 py-2.5 text-slate-600">{formatDate(s.periodTo)}</td>
                <td className="px-4 py-2.5 tabular-nums">{s.orderCount}</td>
                <td className="px-4 py-2.5">
                  <SettlementStatusBadge status={s.status} />
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">
                  {s.utrNumber ? (
                    <>
                      UTR <span className="font-mono">{s.utrNumber}</span>
                      {s.paidAt && <span className="block text-slate-500">{formatDateTime(s.paidAt)}</span>}
                    </>
                  ) : (
                    <span>a/c ••{s.bankAccountLast4}</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(s.netAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} noun="payouts" onPage={(n) => setParams({ pageNumber: n })} />
    </div>
  )
}

function OrdersTab() {
  const [search, setSearch] = useState('')
  const { page, error, load, params, setParams } = useList<Posting, { pageNumber?: number; search?: string }>((p) => sellerFinanceService.postings(p), {})
  return (
    <>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setParams({ ...params, search: search.trim() || undefined, pageNumber: 1 })
        }}
      >
        <input className="input max-w-xs" placeholder="Order number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search by order number" />
        <button className="btn btn-outline">Search</button>
      </form>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader />
      ) : (
        <div className="card overflow-hidden">
          <PostingsTable items={page.items} />
          <Pager page={page} noun="orders" onPage={(n) => setParams({ ...params, pageNumber: n })} />
        </div>
      )}
    </>
  )
}

function LedgerTab() {
  const { page, error, load, params, setParams } = useList<LedgerEntry, { pageNumber?: number; entryType?: LedgerEntryType; settled?: boolean }>(
    (p) => sellerFinanceService.ledger(p),
    {},
  )
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input max-w-[14rem]" value={params.entryType ?? ''} onChange={(e) => setParams({ ...params, entryType: (e.target.value || undefined) as LedgerEntryType | undefined, pageNumber: 1 })} aria-label="Entry type">
          <option value="">All entries</option>
          {Object.entries(LEDGER_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          className="input max-w-[14rem]"
          value={params.settled === undefined ? '' : String(params.settled)}
          onChange={(e) => setParams({ ...params, settled: e.target.value === '' ? undefined : e.target.value === 'true', pageNumber: 1 })}
          aria-label="Payout"
        >
          <option value="">Paid and unpaid</option>
          <option value="false">Not in a payout yet</option>
          <option value="true">In a payout</option>
        </select>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader />
      ) : (
        <div className="card overflow-hidden">
          <LedgerTable items={page.items} empty="No ledger entries yet." />
          <Pager page={page} noun="entries" onPage={(n) => setParams({ ...params, pageNumber: n })} />
        </div>
      )}
    </>
  )
}

function StatementTab() {
  const [period, setPeriod] = useState<Period>(monthToDate)
  const [st, setSt] = useState<Statement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setSt(await sellerFinanceService.statement(period.from, period.to))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the statement.'))
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void load()
  }, [load])

  const name = `VIENTO-statement-${period.from}-${period.to}`
  return (
    <>
      <PeriodPicker value={period} onChange={setPeriod}>
        <DownloadButton label="PDF" fileName={`${name}.pdf`} get={() => sellerFinanceService.statementFile('pdf', period.from, period.to)} />
        <DownloadButton label="CSV" fileName={`${name}.csv`} get={() => sellerFinanceService.statementFile('csv', period.from, period.to)} />
      </PeriodPicker>
      {error ? <ErrorState message={error} onRetry={load} /> : !st ? <PageLoader /> : <StatementView st={st} loading={loading} />}
    </>
  )
}

export function StatementView({ st, loading }: { st: Statement; loading?: boolean }) {
  const t = st.totals
  const rows: Array<[string, number]> = [
    ['Sales', t.sales],
    ['Refunds', t.refunds],
    ['Commission', t.commission],
    ['GST on commission', t.commissionGst],
    ['TCS', t.tcs],
    ['Shipping', t.shipping],
    ['Adjustments', t.adjustments],
    ['Payouts', t.payouts],
  ]
  return (
    <div className={cn('grid gap-5 lg:grid-cols-3', loading && 'opacity-60')}>
      <section className="card p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          Summary {loading && <Spinner className="h-4 w-4" />}
        </h3>
        <p className="text-xs text-slate-500">
          {st.legalName ?? st.storeName}
          {st.gstin ? ` · GSTIN ${st.gstin}` : ''}
        </p>
        <dl className="mt-3 divide-y divide-slate-100 text-sm">
          <div className="flex justify-between py-2 font-semibold">
            <dt>Opening balance</dt>
            <dd className="tabular-nums">{money(t.openingBalance)}</dd>
          </div>
          {rows.map(([label, v]) => (
            <div key={label} className="flex justify-between py-2">
              <dt className="text-slate-600">{label}</dt>
              <dd className={cn('tabular-nums', v < 0 && 'text-red-700')}>{v < 0 ? `−${money(-v)}` : money(v)}</dd>
            </div>
          ))}
          <div className="flex justify-between py-2 font-bold">
            <dt>Closing balance</dt>
            <dd className="tabular-nums">{money(t.closingBalance)}</dd>
          </div>
        </dl>
      </section>
      <section className="card overflow-hidden lg:col-span-2">
        <h3 className="px-5 pt-4 text-sm font-bold">{t.entryCount} entries</h3>
        <div className="mt-2">
          <LedgerTable items={st.entries} empty="No entries in this period." />
        </div>
      </section>
    </div>
  )
}

/** /seller/payments/:settlementNumber */
export function SellerSettlementPage() {
  const { settlementNumber = '' } = useParams()
  const [s, setS] = useState<Settlement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null)
    try {
      setS(await sellerFinanceService.settlement(settlementNumber))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the payout.'))
    }
  }, [settlementNumber])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8 lg:py-10">
      <SellerNav />
      <Link to="/seller/payments" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All payouts
      </Link>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !s ? (
        <PageLoader label="Loading payout…" />
      ) : (
        <>
          <h1 className="mb-1 text-2xl font-extrabold">Payout {s.settlementNumber}</h1>
          <p className="mb-5 text-sm text-slate-500">
            Money available up to {formatDate(s.periodTo)} · created {formatDateTime(s.createdAt)}
          </p>
          <SettlementDetail s={s} />
        </>
      )}
    </div>
  )
}
