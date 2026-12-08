import { Fragment, useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ErrorState, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { errorMessage } from '@/components/seller/SellerNav'
import { BarList, DailyChart, dayLabel, DownloadButton, Kpi, lastDays, money, num, Pager, pct, PeriodPicker, type Period } from '@/components/finance/FinanceUi'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDateTime } from '@/lib/format'
import { adminReportsService, auditService, type ReportName } from '@/services/financeService'
import type { AuditEntry, AuditParams, ListReport, Reconciliation, ReturnsReport, SalesReport, SellerPayables, TopProduct, TopSeller } from '@/types/finance'

/* ======================================================================
   Admin > Reports (reports.view): sales, products, sellers, returns,
   payments reconciliation and seller payables / TCS, each with a CSV.
   Admin > Audit log (SuperAdmin).
   ====================================================================== */

const TABS: Array<{ key: ReportName; label: string; defaultDays: number }> = [
  { key: 'sales', label: 'Sales', defaultDays: 30 },
  { key: 'top-products', label: 'Products', defaultDays: 30 },
  { key: 'top-sellers', label: 'Sellers', defaultDays: 30 },
  { key: 'returns', label: 'Returns', defaultDays: 30 },
  { key: 'reconciliation', label: 'Payments reconciliation', defaultDays: 7 },
  { key: 'seller-payables', label: 'Seller payables & TCS', defaultDays: 30 },
]

/** Loads one report for the period; keeps the previous data on screen while reloading. */
function useReport<T>(get: (p: Period) => Promise<T>, period: Period, key = '') {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setData(await get(period))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the report.'))
    } finally {
      setLoading(false)
    }
  }, [period, key])
  useEffect(() => {
    void load()
  }, [load])
  return { data, error, loading, load }
}

export function ReportsAdminPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('report')) ?? TABS[0]!
  const [period, setPeriod] = useState<Period>(() => lastDays(tab.defaultDays))

  const select = (key: ReportName) => {
    const t = TABS.find((x) => x.key === key)!
    setParams(key === 'sales' ? {} : { report: key }, { replace: true })
    if (t.defaultDays !== tab.defaultDays) setPeriod(lastDays(t.defaultDays))
  }

  return (
    <>
      <AdminPageHeader title="Reports" description="Days are India time; both dates are included. Download any report as CSV." />
      <div className="mb-4 inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="Reports">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab.key === t.key}
            onClick={() => select(t.key)}
            className={cn('rounded-lg px-4 py-2 text-sm font-semibold', tab.key === t.key ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <PeriodPicker value={period} onChange={setPeriod}>
        <DownloadButton label="CSV" fileName={`VIENTO-${tab.key}-${period.from}-${period.to}.csv`} get={() => adminReportsService.csv(tab.key, { from: period.from, to: period.to })} />
      </PeriodPicker>
      {tab.key === 'sales' && <SalesTab period={period} />}
      {tab.key === 'top-products' && <ProductsTab period={period} />}
      {tab.key === 'top-sellers' && <SellersTab period={period} />}
      {tab.key === 'returns' && <ReturnsTab period={period} />}
      {tab.key === 'reconciliation' && <ReconciliationTab period={period} />}
      {tab.key === 'seller-payables' && <PayablesTab period={period} />}
    </>
  )
}

function Shell<T>({ r, children }: { r: { data: T | null; error: string | null; loading: boolean; load: () => Promise<void> }; children: (d: T) => React.ReactNode }) {
  if (r.error) return <ErrorState message={r.error} onRetry={r.load} />
  if (!r.data) return <PageLoader />
  return <div className={cn('space-y-5 transition-opacity', r.loading && 'opacity-60')}>{children(r.data)}</div>
}

const th = 'px-4 py-2.5 font-medium'
const thr = 'px-4 py-2.5 text-right font-medium'
const td = 'px-4 py-2.5'
const tdr = 'px-4 py-2.5 text-right tabular-nums'

function SalesTab({ period }: { period: Period }) {
  const r = useReport<SalesReport>((p) => adminReportsService.sales(p), period)
  return (
    <Shell r={r}>
      {(d) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="GMV" value={money(d.totals.gmv)} sub={`${num(d.totals.orders)} orders · ${num(d.totals.units)} units`} />
            <Kpi label="Net sales" value={money(d.totals.netSales)} sub="GMV less cancelled and returned" />
            <Kpi label="Discounts" value={money(d.totals.discount)} sub={`Shipping ${money(d.totals.shipping)} · COD fees ${money(d.totals.codFee)}`} />
            <Kpi label="Cancelled / returned" value={`${money(d.totals.cancelled)} / ${money(d.totals.returned)}`} sub={`${num(d.totals.codOrders)} COD orders`} />
          </div>
          <DailyChart data={d.days.map((x) => ({ day: x.day, orders: x.orders, amount: x.gmv }))} title="GMV per day" valueLabel="GMV" />
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className={th}>Day</th>
                  <th className={thr}>Orders</th>
                  <th className={thr}>Units</th>
                  <th className={thr}>Items</th>
                  <th className={thr}>Discount</th>
                  <th className={thr}>GMV</th>
                  <th className={thr}>GST incl.</th>
                  <th className={thr}>Cancelled</th>
                  <th className={thr}>Returned</th>
                  <th className={thr}>Net sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.days.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                      No orders in this period.
                    </td>
                  </tr>
                )}
                {d.days.map((x) => (
                  <tr key={x.day}>
                    <td className={td}>{dayLabel(x.day, true)}</td>
                    <td className={tdr}>{x.orders}</td>
                    <td className={tdr}>{x.units}</td>
                    <td className={tdr}>{money(x.itemsValue)}</td>
                    <td className={tdr}>{money(x.discount)}</td>
                    <td className={cn(tdr, 'font-semibold')}>{money(x.gmv)}</td>
                    <td className={tdr}>{money(x.tax)}</td>
                    <td className={tdr}>{money(x.cancelled)}</td>
                    <td className={tdr}>{money(x.returned)}</td>
                    <td className={cn(tdr, 'font-semibold')}>{money(x.netSales)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Shell>
  )
}

function ProductsTab({ period }: { period: Period }) {
  const [sortBy, setSortBy] = useState<'revenue' | 'units'>('revenue')
  const r = useReport<ListReport<TopProduct>>((p) => adminReportsService.topProducts({ ...p, top: 50, sortBy }), period, sortBy)
  return (
    <>
      <div className="mb-3 inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Sort by">
        {(['revenue', 'units'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={sortBy === s} onClick={() => setSortBy(s)} className={cn('rounded-md px-3 py-1.5 text-xs font-semibold', sortBy === s ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}>
            By {s}
          </button>
        ))}
      </div>
      <Shell r={r}>
        {(d) => (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>Product</th>
                  <th className={th}>Seller</th>
                  <th className={thr}>Orders</th>
                  <th className={thr}>Units</th>
                  <th className={thr}>Returned</th>
                  <th className={thr}>Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No sales in this period.
                    </td>
                  </tr>
                )}
                {d.items.map((p, i) => (
                  <tr key={p.productId}>
                    <td className={cn(td, 'text-slate-400')}>{i + 1}</td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <ProductImage src={p.imageUrl} alt="" className="h-9 w-9 rounded-lg" />
                        {p.productSlug ? (
                          <Link to={`/products/${p.productSlug}`} className="font-medium text-navy-900 hover:underline">
                            {p.productName}
                          </Link>
                        ) : (
                          <span className="font-medium text-navy-900">{p.productName}</span>
                        )}
                      </div>
                    </td>
                    <td className={cn(td, 'text-slate-600')}>{p.sellerName}</td>
                    <td className={tdr}>{p.orders}</td>
                    <td className={tdr}>{p.units}</td>
                    <td className={tdr}>{p.returnedUnits || '-'}</td>
                    <td className={cn(tdr, 'font-semibold')}>{money(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Shell>
    </>
  )
}

function SellersTab({ period }: { period: Period }) {
  const r = useReport<ListReport<TopSeller>>((p) => adminReportsService.topSellers({ ...p, top: 50 }), period)
  return (
    <Shell r={r}>
      {(d) => (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className={th}>Seller</th>
                <th className={thr}>Orders</th>
                <th className={thr}>Delivered</th>
                <th className={thr}>Cancelled</th>
                <th className={thr}>RTO</th>
                <th className={thr}>Returns</th>
                <th className={thr}>Units</th>
                <th className={thr}>GMV</th>
                <th className={thr}>Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No orders in this period.
                  </td>
                </tr>
              )}
              {d.items.map((s) => (
                <tr key={s.sellerId}>
                  <td className={td}>
                    <p className="font-medium text-navy-900">
                      {s.sellerName} {s.isOfficialStore && <span className="ml-1 rounded bg-gold-400/20 px-1.5 text-[10px] font-bold text-navy-900">OFFICIAL</span>}
                    </p>
                    <p className="font-mono text-xs text-slate-500">{s.sellerCode}</p>
                  </td>
                  <td className={tdr}>{s.orders}</td>
                  <td className={tdr}>{s.delivered}</td>
                  <td className={tdr}>{s.cancelled}</td>
                  <td className={tdr}>{s.rto}</td>
                  <td className={tdr}>{s.returns}</td>
                  <td className={tdr}>{s.units}</td>
                  <td className={cn(tdr, 'font-semibold')}>{money(s.gmv)}</td>
                  <td className={tdr}>{s.rating ? s.rating.toFixed(1) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  )
}

function ReturnsTab({ period }: { period: Period }) {
  const r = useReport<ReturnsReport>((p) => adminReportsService.returns(p), period)
  return (
    <Shell r={r}>
      {(d) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Return rate" value={pct(d.totals.returnRatePercent)} sub={`${num(d.totals.unitsReturned)} of ${num(d.totals.unitsDelivered)} delivered units`} tone={d.totals.returnRatePercent > 10 ? 'warn' : undefined} />
            <Kpi label="Requests" value={num(d.totals.requests)} sub={`${d.totals.returns} returns · ${d.totals.exchanges} exchanges`} />
            <Kpi label="Open / rejected" value={`${d.totals.open} / ${d.totals.rejected}`} sub={`${d.totals.cancelledByBuyer} cancelled by the buyer`} />
            <Kpi label="Refund value" value={money(d.totals.refundValue)} />
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <section className="card p-5">
              <h3 className="mb-3 text-sm font-bold">Reasons (requests)</h3>
              <BarList items={d.reasons.map((x) => ({ key: x.reasonCode, label: x.label ?? x.reasonCode, value: x.requests, sub: money(x.refundValue) }))} />
            </section>
            <section className="card p-5">
              <h3 className="mb-3 text-sm font-bold">Categories (units)</h3>
              <BarList items={d.categories.map((x) => ({ key: String(x.categoryId), label: x.categoryName, value: x.units, sub: `${x.requests} req.` }))} />
            </section>
            <section className="card p-5">
              <h3 className="mb-3 text-sm font-bold">Sellers (requests)</h3>
              <BarList items={d.sellers.map((x) => ({ key: String(x.sellerId), label: x.sellerName ?? x.sellerCode, value: x.requests, sub: `${x.accepted} accepted` }))} />
            </section>
          </div>
        </>
      )}
    </Shell>
  )
}

const ISSUE_LABELS: Record<string, string> = {
  CapturedNoOrder: 'Captured, no order',
  AmountMismatch: 'Amount mismatch',
  PaidNoCapture: 'Order paid, no capture',
  RefundFailed: 'Refund failed',
  CodNotRemitted: 'COD not remitted',
}

function ReconciliationTab({ period }: { period: Period }) {
  const r = useReport<Reconciliation>((p) => adminReportsService.reconciliation(p), period)
  return (
    <Shell r={r}>
      {(d) => (
        <>
          <div className={cn('flex items-center gap-3 rounded-2xl border px-5 py-3 text-sm', d.isBalanced ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900')}>
            {d.isBalanced ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden /> : <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden />}
            <span>
              {d.isBalanced
                ? 'Balanced: captured gateway payments equal the online orders paid, and every payment matches its order.'
                : 'Not balanced: compare the payments below with the gateway report and look into the exceptions.'}
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Captured (gateway)" value={money(d.totals.capturedAmount)} sub={`${d.totals.capturedCount} payments`} />
            <Kpi label="Online orders paid" value={money(d.totals.onlineOrdersAmount)} sub={`${d.totals.onlineOrders} orders`} />
            <Kpi label="Refunds" value={money(d.totals.gatewayRefunds + d.totals.bankRefunds)} sub={`Gateway ${money(d.totals.gatewayRefunds)} · bank ${money(d.totals.bankRefunds)}`} />
            <Kpi label="Net gateway settlement" value={money(d.totals.netGatewayAmount)} sub="Captured less gateway refunds (before gateway fees)" />
            <Kpi label="COD collected" value={money(d.totals.codCollected)} />
            <Kpi label="COD remitted" value={money(d.totals.codRemitted)} />
            <Kpi label="COD with couriers" value={money(d.totals.codOutstanding)} tone={d.totals.codOutstanding > 0 ? 'warn' : undefined} />
          </div>

          <section className="card overflow-hidden">
            <h3 className="px-5 pt-4 text-sm font-bold">Exceptions ({d.exceptions.length})</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className={th}>Type</th>
                    <th className={th}>Reference</th>
                    <th className={th}>Detail</th>
                    <th className={th}>When</th>
                    <th className={thr}>Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.exceptions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        No exceptions.
                      </td>
                    </tr>
                  )}
                  {d.exceptions.map((x, i) => (
                    <tr key={`${x.type}-${x.reference}-${i}`}>
                      <td className={td}>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/25 ring-inset">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> {ISSUE_LABELS[x.type] ?? x.type}
                        </span>
                      </td>
                      <td className={cn(td, 'font-mono text-xs')}>
                        {x.orderNumber ? (
                          <Link to={`/admin/orders/${x.orderNumber}`} className="text-navy-800 hover:underline">
                            {x.reference ?? x.orderNumber}
                          </Link>
                        ) : (
                          x.reference
                        )}
                      </td>
                      <td className={cn(td, 'text-slate-600')}>{x.detail}</td>
                      <td className={cn(td, 'whitespace-nowrap text-slate-500')}>{formatDateTime(x.at)}</td>
                      <td className={cn(tdr, 'font-semibold')}>{money(x.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card overflow-hidden">
            <h3 className="px-5 pt-4 text-sm font-bold">Captured payments ({d.payments.length})</h3>
            <p className="px-5 text-xs text-slate-500">Match these one by one with the payment gateway&apos;s settlement report (gateway payment id and amount).</p>
            <div className="mt-2 max-h-[28rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className={th}>Captured</th>
                    <th className={th}>Gateway payment</th>
                    <th className={th}>Order</th>
                    <th className={thr}>Amount</th>
                    <th className={thr}>Order total</th>
                    <th className={th}>Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.payments.map((x) => (
                    <tr key={x.transactionId}>
                      <td className={cn(td, 'whitespace-nowrap text-slate-500')}>{formatDateTime(x.capturedAt)}</td>
                      <td className={td}>
                        <p className="font-mono text-xs">{x.gatewayPaymentId}</p>
                        <p className="text-xs text-slate-500">
                          {x.gateway}
                          {x.method ? ` · ${x.method}` : ''}
                        </p>
                      </td>
                      <td className={cn(td, 'font-mono text-xs')}>
                        {x.orderNumber ? (
                          <Link to={`/admin/orders/${x.orderNumber}`} className="text-navy-800 hover:underline">
                            {x.orderNumber}
                          </Link>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className={cn(tdr, 'font-semibold')}>{money(x.amount)}</td>
                      <td className={tdr}>{x.orderTotal !== undefined && x.orderTotal !== null ? money(x.orderTotal) : '-'}</td>
                      <td className={td}>
                        {x.issue ? (
                          <span className="text-xs font-semibold text-amber-800">{ISSUE_LABELS[x.issue] ?? x.issue}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Matched
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Shell>
  )
}

function PayablesTab({ period }: { period: Period }) {
  const r = useReport<SellerPayables>((p) => adminReportsService.sellerPayables(p), period)
  return (
    <Shell r={r}>
      {(d) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Net sales posted" value={money(d.totals.netSales)} sub={`${num(d.totals.orders)} seller orders`} />
            <Kpi label="Commission" value={money(d.totals.commission)} sub={`GST on commission ${money(d.totals.commissionGst)}`} />
            <Kpi label="TCS collected" value={money(d.totals.tcs)} sub={`On taxable value ${money(d.totals.taxableValue)} (GSTR-8)`} />
            <Kpi label="Net payable to sellers" value={money(d.totals.netPayable)} />
          </div>
          <p className="text-xs text-slate-500">By posting date: seller orders posted to the ledger in this period. Use the CSV with GSTIN and state for GSTR-8.</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className={th}>Seller</th>
                  <th className={th}>GSTIN</th>
                  <th className={thr}>Orders</th>
                  <th className={thr}>Net sales</th>
                  <th className={thr}>Taxable value</th>
                  <th className={thr}>Commission</th>
                  <th className={thr}>GST</th>
                  <th className={thr}>TCS</th>
                  <th className={thr}>Shipping</th>
                  <th className={thr}>Net payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.sellers.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                      Nothing posted in this period.
                    </td>
                  </tr>
                )}
                {d.sellers.map((s) => (
                  <tr key={s.sellerId}>
                    <td className={td}>
                      <Link to={`/admin/finance?tab=ledger&sellerId=${s.sellerId}`} className="font-medium text-navy-900 hover:underline">
                        {s.sellerName ?? s.sellerCode}
                      </Link>
                      <p className="text-xs text-slate-500">{s.legalName}</p>
                    </td>
                    <td className={cn(td, 'font-mono text-xs')}>{s.gstin ?? <span className="text-amber-700">Not registered</span>}</td>
                    <td className={tdr}>{s.orders}</td>
                    <td className={tdr}>{money(s.netSales)}</td>
                    <td className={tdr}>{money(s.taxableValue)}</td>
                    <td className={tdr}>{money(s.commission)}</td>
                    <td className={tdr}>{money(s.commissionGst)}</td>
                    <td className={tdr}>{money(s.tcs)}</td>
                    <td className={tdr}>{money(s.shippingCredit)}</td>
                    <td className={cn(tdr, 'font-semibold')}>{money(s.netPayable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Shell>
  )
}

// ---------------------------------------------------------------- Audit log

export function AuditLogPage() {
  const [params, setParams] = useState<AuditParams>({})
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<PagedResult<AuditEntry> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setPage(await auditService.list(params))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the audit log.'))
    } finally {
      setLoading(false)
    }
  }, [params])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <AdminPageHeader title="Audit log" description="Every admin change: who, what, when and the result. Request bodies are not stored; finance actions keep their details." />
      <form
        className="card mb-4 flex flex-wrap items-end gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault()
          setParams({ ...params, search: search.trim() || undefined, pageNumber: 1 })
        }}
      >
        <label className="text-xs text-slate-500">
          Search
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input className="input py-1.5 pl-9 text-sm" placeholder="Action, user, id…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </span>
        </label>
        <label className="text-xs text-slate-500">
          Area
          <select className="input mt-1 py-1.5 text-sm" value={params.entityType ?? ''} onChange={(e) => setParams({ ...params, entityType: e.target.value || undefined, pageNumber: 1 })}>
            <option value="">All</option>
            {['finance', 'settlements', 'ledger', 'commission-rules', 'cod-collections', 'sellers', 'products', 'orders', 'returns', 'refunds', 'coupons', 'content', 'notifications', 'tickets', 'reviews', 'settings'].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-500">
          From
          <input type="date" className="input mt-1 py-1.5 text-sm" value={params.from ?? ''} onChange={(e) => setParams({ ...params, from: e.target.value || undefined, pageNumber: 1 })} />
        </label>
        <label className="text-xs text-slate-500">
          To
          <input type="date" className="input mt-1 py-1.5 text-sm" value={params.to ?? ''} onChange={(e) => setParams({ ...params, to: e.target.value || undefined, pageNumber: 1 })} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={!!params.failedOnly} onChange={(e) => setParams({ ...params, failedOnly: e.target.checked || undefined, pageNumber: 1 })} /> Failed only
        </label>
        <button className="btn btn-outline btn-sm mb-0.5">{loading ? <Spinner className="h-4 w-4" /> : 'Apply'}</button>
      </form>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !page ? (
        <PageLoader />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Who</th>
                  <th className={th}>Action</th>
                  <th className={th}>Record</th>
                  <th className={th}>Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {page.items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No entries.
                    </td>
                  </tr>
                )}
                {page.items.map((a) => {
                  const hasDetail = !!(a.oldValues || a.newValues)
                  const failed = (a.statusCode ?? 200) >= 400
                  return (
                    <Fragment key={a.id}>
                      <tr className={cn('hover:bg-slate-50/70', hasDetail && 'cursor-pointer')} onClick={() => hasDetail && setOpen(open === a.id ? null : a.id)}>
                        <td className={cn(td, 'whitespace-nowrap text-slate-500')}>{formatDateTime(a.at)}</td>
                        <td className={td}>{a.userName ?? (a.userId ? `User ${a.userId}` : 'System')}</td>
                        <td className={td}>
                          <span className="font-mono text-xs text-navy-900">{a.action}</span>
                          {hasDetail && <span className="ml-2 text-xs text-navy-700">{open === a.id ? 'Hide' : 'Details'}</span>}
                        </td>
                        <td className={cn(td, 'text-xs text-slate-600')}>
                          {a.entityType}
                          {a.entityId ? ` #${a.entityId}` : ''}
                        </td>
                        <td className={td}>
                          {a.statusCode ? (
                            <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', failed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700')}>{a.statusCode}</span>
                          ) : (
                            <span className="text-xs text-slate-400">Recorded</span>
                          )}
                        </td>
                      </tr>
                      {open === a.id && (
                        <tr className="bg-slate-50/60">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="grid gap-3 md:grid-cols-2">
                              {a.oldValues && <JsonBlock title="Before" text={a.oldValues} />}
                              {a.newValues && <JsonBlock title="Details" text={a.newValues} />}
                            </div>
                            {a.correlationId && <p className="mt-2 font-mono text-[11px] text-slate-400">Correlation id {a.correlationId}</p>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} noun="entries" onPage={(n) => setParams({ ...params, pageNumber: n })} />
        </div>
      )}
    </>
  )
}

function JsonBlock({ title, text }: { title: string; text: string }) {
  let pretty = text
  try {
    pretty = JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    /* not JSON */
  }
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-500">{title}</p>
      <pre className="max-h-64 overflow-auto rounded-lg bg-white p-3 text-xs text-navy-900 ring-1 ring-slate-200">{pretty}</pre>
    </div>
  )
}
