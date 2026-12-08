import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ErrorState, OrderStatusBadge, PageLoader, PaymentBadge, ProductImage, Spinner } from '@/components/ui'
import { BarList, DailyChart, Kpi, lastDays, money, num, pct, PeriodPicker, type Period } from '@/components/finance/FinanceUi'
import { errorMessage } from '@/components/seller/SellerNav'
import { useAdminAuth } from '@/context/AdminAuthContext'
import { adminOrdersService } from '@/services/commerceService'
import { adminCatalogService } from '@/services/catalogService'
import { adminReportsService } from '@/services/financeService'
import type { OrderListItem } from '@/types/commerce'
import type { StockItem } from '@/types/catalog'
import type { AdminDashboard } from '@/types/finance'
import { cn, formatDate } from '@/lib/format'
import { StockLevelBadge } from './InventoryPage'

/** Admin home: KPIs and charts from /admin/reports/dashboard (reports.view), work waiting, low stock and recent orders. */
export default function DashboardPage() {
  const { session } = useAdminAuth()
  const canReport = !!session?.permissions.includes('reports.view')
  const [period, setPeriod] = useState<Period>(() => lastDays(30))
  const [d, setD] = useState<AdminDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [lowStock, setLowStock] = useState<StockItem[] | null>(null)
  const [recent, setRecent] = useState<OrderListItem[] | null>(null)

  const load = useCallback(async () => {
    if (!canReport) return setLoading(false)
    setError(null)
    setLoading(true)
    try {
      setD(await adminReportsService.dashboard({ from: period.from, to: period.to }))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [period, canReport])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    adminCatalogService
      .inventory({ filter: 'low', pageSize: 6, sortBy: 'available', sortDir: 'asc' })
      .then((p) => setLowStock(p.items))
      .catch(() => setLowStock([]))
    adminOrdersService
      .list({ pageSize: 6, sortBy: 'placedAt', sortDir: 'desc' })
      .then((p) => setRecent(p.items))
      .catch(() => setRecent([]))
  }, [])

  const q = d?.queue
  const work = q
    ? [
        { label: 'Seller applications', value: q.sellersToReview, to: '/admin/sellers' },
        { label: 'Products to approve', value: q.productsToApprove, to: '/admin/products' },
        { label: 'Orders awaiting seller', value: q.ordersAwaitingAcceptance, to: '/admin/orders' },
        { label: 'Open returns', value: q.openReturns, to: '/admin/returns' },
        { label: 'Refunds to process', value: q.refundsToProcess, to: '/admin/refunds' },
        { label: 'Paid, order not placed', value: q.paidNotPlaced, to: '/admin/refunds' },
        { label: 'Open tickets', value: q.openTickets, to: '/admin/tickets' },
        { label: 'Reviews to moderate', value: q.reviewsToModerate, to: '/admin/reviews' },
        { label: `Payouts to transfer (${money(q.settlementsToPayAmount)})`, value: q.settlementsToPay, to: '/admin/settlements' },
      ]
    : []

  return (
    <>
      <AdminPageHeader title="Dashboard" description="Marketplace numbers for the period (India time). Full reports and CSV downloads are under Reports." />

      {!canReport ? (
        <p className="card mb-6 p-5 text-sm text-slate-600">Sales figures need the reports.view permission. Sign in again after the Phase 7 deployment if you should have it.</p>
      ) : (
        <>
          <PeriodPicker value={period} onChange={setPeriod}>
            {loading && d && <Spinner className="h-4 w-4" />}
            <Link to="/admin/reports" className="btn btn-outline btn-sm">
              Reports <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </PeriodPicker>
          {error ? (
            <ErrorState message={error} onRetry={load} />
          ) : !d ? (
            <PageLoader label="Loading dashboard…" />
          ) : (
            <div className={cn('space-y-6', loading && 'opacity-60')}>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi label="GMV" value={money(d.kpis.gmv)} sub={`${num(d.kpis.orders)} orders · ${num(d.kpis.units)} units`} />
                <Kpi label="Net sales" value={money(d.kpis.netSales)} sub={`Cancelled ${money(d.kpis.cancelledValue)} · returned ${money(d.kpis.returnedValue)}`} />
                <Kpi label="Average order value" value={money(d.kpis.averageOrderValue)} sub={`${num(d.kpis.buyers)} buyers · ${num(d.kpis.newBuyers)} new`} />
                <Kpi
                  label="Return rate"
                  value={pct(d.kpis.returnRatePercent)}
                  sub={`${num(d.kpis.returnedUnits)} of ${num(d.kpis.deliveredUnits)} delivered units`}
                  tone={d.kpis.returnRatePercent > 10 ? 'warn' : undefined}
                />
                <Kpi label="Commission earned" value={money(d.kpis.commissionEarned)} sub="Posted orders, before GST" />
                <Kpi label="TCS collected" value={money(d.kpis.tcsCollected)} sub="Posted orders (GSTR-8)" />
                <Kpi label="Active sellers" value={num(d.kpis.activeSellers)} sub="With orders in the period" />
                <Kpi label="COD with couriers" value={money(d.queue.codNotRemitted)} sub="Collected, not yet remitted" tone={d.queue.codNotRemitted > 0 ? 'warn' : undefined} />
              </div>

              <div className="grid gap-6 xl:grid-cols-3">
                <div className="xl:col-span-2">
                  <DailyChart data={d.daily} title="Orders per day" />
                </div>
                <section className="card p-5">
                  <h2 className="text-base font-bold">Work waiting</h2>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {work.map((w) => (
                      <li key={w.label}>
                        <Link to={w.to} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-navy-700">
                          <span className="text-slate-600">{w.label}</span>
                          <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums', w.value > 0 ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-500')}>{w.value}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
                <section className="card p-5">
                  <h2 className="mb-3 text-base font-bold">Order status</h2>
                  <BarList items={d.orderStatuses.map((s) => ({ key: s.key, label: s.label, value: s.count }))} />
                </section>
                <section className="card p-5">
                  <h2 className="mb-3 text-base font-bold">Payment method</h2>
                  <BarList items={d.paymentMethods.map((m) => ({ key: m.key, label: m.label, value: m.amount, sub: `${m.count} orders` }))} format={money} />
                </section>
                <section className="card p-5 lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold">Top products</h2>
                    <Link to="/admin/reports?report=top-products" className="text-xs font-semibold text-navy-700 hover:underline">
                      All
                    </Link>
                  </div>
                  {d.topProducts.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No sales in this period.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-slate-100">
                      {d.topProducts.map((p) => (
                        <li key={p.productId} className="flex items-center gap-3 py-2">
                          <ProductImage src={p.imageUrl} alt="" className="h-9 w-9 rounded-lg" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-navy-900">{p.productName}</p>
                            <p className="truncate text-xs text-slate-500">
                              {p.sellerName} · {p.units} units
                            </p>
                          </div>
                          <span className="text-sm font-semibold tabular-nums">{money(p.revenue)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <section className="card overflow-hidden">
                <div className="flex items-center justify-between px-5 pt-4">
                  <h2 className="text-base font-bold">Top sellers</h2>
                  <Link to="/admin/reports?report=top-sellers" className="text-xs font-semibold text-navy-700 hover:underline">
                    All
                  </Link>
                </div>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Seller</th>
                        <th className="px-5 py-2.5 text-right font-medium">Orders</th>
                        <th className="px-5 py-2.5 text-right font-medium">Cancelled</th>
                        <th className="px-5 py-2.5 text-right font-medium">Returns</th>
                        <th className="px-5 py-2.5 text-right font-medium">GMV</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {d.topSellers.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                            No orders in this period.
                          </td>
                        </tr>
                      )}
                      {d.topSellers.map((s) => (
                        <tr key={s.sellerId}>
                          <td className="px-5 py-2.5">
                            <span className="font-medium text-navy-900">{s.sellerName}</span> <span className="font-mono text-xs text-slate-500">{s.sellerCode}</span>
                          </td>
                          <td className="px-5 py-2.5 text-right tabular-nums">{s.orders}</td>
                          <td className="px-5 py-2.5 text-right tabular-nums">{s.cancelled}</td>
                          <td className="px-5 py-2.5 text-right tabular-nums">{s.returns}</td>
                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{money(s.gmv)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section className="card overflow-hidden xl:col-span-2" aria-labelledby="recent-heading">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 id="recent-heading" className="text-base font-bold">
              Recent orders
            </h2>
            <Link to="/admin/orders" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Order</th>
                  <th className="px-5 py-2.5 font-medium">Customer</th>
                  <th className="px-5 py-2.5 font-medium">Date</th>
                  <th className="px-5 py-2.5 font-medium">Payment</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent === null && (
                  <tr>
                    <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                      Loading…
                    </td>
                  </tr>
                )}
                {recent?.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                      No orders (or no orders.manage permission).
                    </td>
                  </tr>
                )}
                {recent?.map((o) => (
                  <tr key={o.orderNumber} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5">
                      <Link to={`/admin/orders/${o.orderNumber}`} className="font-mono font-semibold text-navy-800 hover:underline">
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-2.5 whitespace-nowrap text-navy-900">{o.buyerName}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap text-slate-500">{formatDate(o.placedAt)}</td>
                    <td className="px-5 py-2.5">
                      <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
                    </td>
                    <td className="px-5 py-2.5">
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{money(o.grandTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card p-5" aria-labelledby="lowstock-heading">
          <div className="flex items-center justify-between">
            <h2 id="lowstock-heading" className="text-base font-bold">
              Low-stock alerts
            </h2>
            <Link to="/admin/inventory" className="text-xs font-semibold text-navy-700 hover:underline">
              View all
            </Link>
          </div>
          {lowStock === null ? (
            <p className="mt-6 text-sm text-slate-500">Loading…</p>
          ) : lowStock.length === 0 ? (
            <p className="mt-6 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">All variants are above their low-stock alert level.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {lowStock.map((s) => (
                <li key={s.variantId} className="flex items-center gap-3 py-3">
                  <ProductImage src={s.imageUrl} alt="" className="h-10 w-10 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-navy-900">{s.productName}</p>
                    <p className="truncate text-xs text-slate-500">
                      {s.variantText ? `${s.variantText} · ` : ''}
                      {s.available} left · {s.seller?.name}
                    </p>
                  </div>
                  <StockLevelBadge available={s.available} threshold={s.lowStockThreshold} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
