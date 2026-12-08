import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Star } from 'lucide-react'
import { ErrorState, ProductImage, Spinner } from '@/components/ui'
import { errorMessage } from '@/components/seller/SellerNav'
import { DailyChart, DownloadButton, Kpi, lastDays, money, num, pct, PeriodPicker, type Period } from '@/components/finance/FinanceUi'
import { sellerFinanceService } from '@/services/financeService'
import type { SellerSalesDashboard } from '@/types/finance'
import { cn, formatDate } from '@/lib/format'

/** The seller dashboard's sales block: KPIs, sales per day, work waiting, top products and payouts. */
export default function SalesOverview() {
  const [period, setPeriod] = useState<Period>(() => lastDays(30))
  const [d, setD] = useState<SellerSalesDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setD(await sellerFinanceService.dashboard({ from: period.from, to: period.to }))
    } catch (e) {
      setError(errorMessage(e, 'Could not load your sales.'))
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void load()
  }, [load])

  const q = d?.queue
  const queue = q
    ? [
        { label: 'To accept', value: q.toAccept, to: '/seller/orders' },
        { label: 'To pack', value: q.toPack, to: '/seller/orders' },
        { label: 'To ship', value: q.toShip, to: '/seller/orders' },
        { label: 'In transit', value: q.inTransit, to: '/seller/orders' },
        { label: 'Open returns', value: q.openReturns, to: '/seller/returns' },
        { label: 'Questions to answer', value: q.questionsToAnswer, to: '/seller/questions' },
      ]
    : []

  return (
    <section className="mt-6" aria-labelledby="sales-heading">
      <div className="mb-3 flex items-center gap-2">
        <h2 id="sales-heading" className="text-lg font-bold">
          Sales
        </h2>
        {loading && d && <Spinner className="h-4 w-4" />}
      </div>
      <PeriodPicker value={period} onChange={setPeriod}>
        <DownloadButton label="Sales CSV" fileName={`VIENTO-my-sales-${period.from}-${period.to}.csv`} get={() => sellerFinanceService.salesCsv({ from: period.from, to: period.to })} />
      </PeriodPicker>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !d ? (
        <div className="card flex justify-center p-10">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className={cn('space-y-5', loading && 'opacity-60')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Sales" value={money(d.kpis.sales)} sub={`${num(d.kpis.orders)} orders · ${num(d.kpis.units)} units`} />
            <Kpi label="Average order" value={money(d.kpis.averageOrderValue)} sub={`${num(d.kpis.delivered)} delivered`} />
            <Kpi
              label="Return rate"
              value={pct(d.kpis.returnRatePercent)}
              sub={`${num(d.kpis.returnedUnits)} of ${num(d.kpis.deliveredUnits)} delivered units`}
              tone={d.kpis.returnRatePercent > 10 ? 'warn' : undefined}
            />
            <Kpi
              label="Cancelled / RTO"
              value={`${num(d.kpis.cancelled)} / ${num(d.kpis.rto)}`}
              sub={
                d.kpis.rating ? (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-gold-400 text-gold-400" aria-hidden /> Store rating {d.kpis.rating.toFixed(1)}
                  </span>
                ) : (
                  'No store rating yet'
                )
              }
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <DailyChart data={d.daily} title="Sales per day" valueLabel="Sales" />
            </div>
            <section className="card p-5">
              <h3 className="text-base font-bold">Work waiting</h3>
              <ul className="mt-3 divide-y divide-slate-100">
                {queue.map((w) => (
                  <li key={w.label}>
                    <Link to={w.to} className="flex items-center justify-between py-2 text-sm hover:text-navy-700">
                      <span className="text-slate-600">{w.label}</span>
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums', w.value > 0 ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-500')}>{w.value}</span>
                    </Link>
                  </li>
                ))}
                <li>
                  <Link to="/seller/inventory" className="flex items-center justify-between py-2 text-sm hover:text-navy-700">
                    <span className="text-slate-600">Low / out of stock</span>
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums', d.lowStockCount + d.outOfStockCount > 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-500')}>
                      {d.lowStockCount} / {d.outOfStockCount}
                    </span>
                  </Link>
                </li>
              </ul>
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Payouts</h3>
                <Link to="/seller/payments" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
                  Payments <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-slate-200 p-3">
                  <dt className="text-xs text-slate-500">Available for next payout</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums">{money(d.payouts.available)}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <dt className="text-xs text-slate-500">On hold</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums">{money(d.payouts.onHold)}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <dt className="text-xs text-slate-500">Not yet posted</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums">{money(d.payouts.awaitingPostingValue)}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <dt className="text-xs text-slate-500">Last payout</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums">{d.payouts.lastPaidAmount !== undefined && d.payouts.lastPaidAmount !== null ? money(d.payouts.lastPaidAmount) : '-'}</dd>
                  {d.payouts.lastPaidAt && <dd className="text-xs text-slate-500">{formatDate(d.payouts.lastPaidAt)}</dd>}
                </div>
              </dl>
              <p className="mt-3 text-xs text-slate-500">{d.payouts.payoutSchedule}</p>
            </section>

            <section className="card p-5">
              <h3 className="text-base font-bold">Top products</h3>
              {d.topProducts.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No sales in this period.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {d.topProducts.map((p) => (
                    <li key={p.productId} className="flex items-center gap-3 py-2">
                      <ProductImage src={p.imageUrl} alt="" className="h-9 w-9 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-navy-900">{p.productName}</p>
                        <p className="text-xs text-slate-500">
                          {p.units} units · {p.orders} orders{p.returnedUnits ? ` · ${p.returnedUnits} returned` : ''}
                        </p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">{money(p.revenue)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </section>
  )
}
