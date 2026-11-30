import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, IndianRupee, LayoutGrid, Package, ShoppingCart, Store, TrendingUp } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import SalesChart, { type MonthPoint } from '@/components/admin/SalesChart'
import { OrderStatusBadge, PageLoader, PaymentBadge, ProductImage } from '@/components/ui'
import { useCatalog } from '@/context/StoreContext'
import { adminOrdersService } from '@/services/commerceService'
import type { OrderListItem } from '@/types/commerce'
import { formatPrice2 } from '@/pages/store/CartPage'
import { cn, formatDate, formatPrice } from '@/lib/format'
import { adminCatalogService } from '@/services/catalogService'
import { adminSellerService } from '@/services/adminSellerService'
import type { SellerStatus } from '@/services/sellerOnboardingService'
import type { ProductStatus, StockItem, StockSummary } from '@/types/catalog'
import { StockLevelBadge } from './InventoryPage'

/** Catalogue and seller numbers come from the API; each call may fail on its own (e.g. a missing permission). */
function useCatalogStats() {
  const [productCounts, setProductCounts] = useState<Record<ProductStatus, number> | null>(null)
  const [stock, setStock] = useState<StockSummary | null>(null)
  const [lowStock, setLowStock] = useState<StockItem[] | null>(null)
  const [sellerCounts, setSellerCounts] = useState<Record<SellerStatus, number> | null>(null)
  useEffect(() => {
    adminCatalogService.productCounts().then(setProductCounts).catch(() => setProductCounts(null))
    adminCatalogService.inventorySummary().then(setStock).catch(() => setStock(null))
    adminCatalogService
      .inventory({ filter: 'low', pageSize: 6, sortBy: 'available', sortDir: 'asc' })
      .then((p) => setLowStock(p.items))
      .catch(() => setLowStock([]))
    adminSellerService.counts().then(setSellerCounts).catch(() => setSellerCounts(null))
  }, [])
  return { productCounts, stock, lowStock, sellerCounts }
}

/** The latest 100 orders (needs orders.manage). Full reports arrive in Phase 7. */
function useRecentOrders() {
  const [orders, setOrders] = useState<OrderListItem[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    setError(null)
    try {
      const page = await adminOrdersService.list({ pageSize: 100, sortBy: 'placedAt', sortDir: 'desc' })
      setOrders(page.items)
      setTotal(page.totalCount)
    } catch (e) {
      setOrders([])
      setError(e instanceof Error ? e.message : 'Could not load orders.')
    }
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])
  return { orders: orders ?? [], loading: orders === null, total, error, reload }
}

export default function DashboardPage() {
  const { orders, loading, total: orderCount, error: ordersError } = useRecentOrders()
  const { categories } = useCatalog()
  const { productCounts, stock, lowStock, sellerCounts } = useCatalogStats()

  const stats = useMemo(() => {
    const revenueOrders = orders.filter((o) => o.status !== 'cancelled' && o.paymentStatus !== 'refunded')
    const revenue = revenueOrders.reduce((s, o) => s + o.grandTotal, 0)
    const now = new Date()
    const months: MonthPoint[] = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
      const inMonth = revenueOrders.filter((o) => {
        const c = new Date(o.placedAt)
        return c.getFullYear() === d.getFullYear() && c.getMonth() === d.getMonth()
      })
      return { label: d.toLocaleDateString('en-IN', { month: 'short' }), revenue: inMonth.reduce((s, o) => s + o.grandTotal, 0), orders: inMonth.length }
    })
    const avgOrder = revenueOrders.length ? revenue / revenueOrders.length : 0
    return { revenue, months, avgOrder, pending: orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length }
  }, [orders])

  if (loading) return <PageLoader label="Loading dashboard…" />

  const n = (v: number | undefined) => (v === undefined ? '-' : v.toLocaleString('en-IN'))
  const totalProducts = productCounts ? Object.values(productCounts).reduce((a, b) => a + b, 0) : undefined
  const pendingProducts = productCounts?.pending ?? 0
  const pendingSellers = sellerCounts ? sellerCounts.submitted + sellerCounts.underReview : 0
  const lowCount = stock ? stock.lowStockCount + stock.outOfStockCount : undefined

  const tiles = [
    {
      label: 'Products',
      value: n(totalProducts),
      sub: productCounts ? `${productCounts.live} live${pendingProducts ? ` · ${pendingProducts} waiting for approval` : ''}` : 'Needs the catalog.approve permission',
      icon: Package,
      to: '/admin/products',
      warn: pendingProducts > 0,
    },
    { label: 'Total orders', value: ordersError ? '-' : orderCount.toLocaleString('en-IN'), sub: ordersError ? 'Needs the orders.manage permission' : `${stats.pending} open (latest 100)`, icon: ShoppingCart, to: '/admin/orders' },
    { label: 'Order value', value: formatPrice(stats.revenue), sub: `Latest ${orders.length} orders · avg. ${formatPrice(stats.avgOrder)}`, icon: IndianRupee, to: '/admin/orders' },
    {
      label: 'Active sellers',
      value: n(sellerCounts?.approved),
      sub: !sellerCounts ? 'Needs the sellers.review permission' : pendingSellers ? `${pendingSellers} application${pendingSellers === 1 ? '' : 's'} to review` : 'No pending applications',
      icon: Store,
      to: '/admin/sellers',
      warn: pendingSellers > 0,
    },
    {
      label: 'Categories',
      value: String(categories.length),
      sub: `${categories.filter((c) => c.liveProductCount > 0).length} with live products`,
      icon: LayoutGrid,
      to: '/admin/categories',
    },
    {
      label: 'Low or out of stock',
      value: n(lowCount),
      sub: !stock ? 'Needs the catalog.approve permission' : lowCount ? `${stock.outOfStockCount} out of stock · ${stock.variantCount} variants tracked` : 'All stock healthy',
      icon: AlertTriangle,
      to: '/admin/inventory',
      warn: (lowCount ?? 0) > 0,
    },
  ]

  const banner = (to: string, Icon: typeof Store, text: React.ReactNode) => (
    <Link to={to} className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900 transition hover:bg-amber-100">
      <Icon className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />
      <span className="flex-1">{text}</span>
      <span className="inline-flex items-center gap-1 font-semibold">
        Review <ArrowRight className="h-4 w-4" aria-hidden />
      </span>
    </Link>
  )

  return (
    <>
      <AdminPageHeader title="Dashboard" description="Live data. Order value covers the latest 100 orders; full reports arrive in Phase 7." />

      {pendingProducts > 0 &&
        banner(
          '/admin/products',
          Package,
          <>
            <strong>
              {pendingProducts} product{pendingProducts === 1 ? '' : 's'}
            </strong>{' '}
            waiting for approval.
          </>,
        )}
      {pendingSellers > 0 &&
        banner(
          '/admin/sellers',
          Store,
          <>
            <strong>
              {pendingSellers} seller application{pendingSellers === 1 ? '' : 's'}
            </strong>{' '}
            waiting for review.
          </>,
        )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to} className="card group p-5 transition hover:border-navy-200 hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">{t.label}</p>
              <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', t.warn ? 'bg-amber-50 text-amber-600' : 'bg-navy-50 text-navy-700')}>
                <t.icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold text-navy-900 tabular-nums">{t.value}</p>
            <p className={cn('mt-1 text-xs', t.warn ? 'font-medium text-amber-700' : 'text-slate-500')}>{t.sub}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section className="card p-6 xl:col-span-2" aria-labelledby="sales-heading">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="sales-heading" className="flex items-center gap-2 text-base font-bold">
                <TrendingUp className="h-4 w-4 text-navy-600" aria-hidden /> Sales overview
              </h2>
              <p className="text-xs text-slate-500">Order value per month, last 6 months (latest 100 orders)</p>
            </div>
          </div>
          <SalesChart data={stats.months} />
        </section>

        <section className="card p-6" aria-labelledby="lowstock-heading">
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

      <section className="card mt-6 overflow-hidden" aria-labelledby="recent-heading">
        <div className="flex items-center justify-between px-6 py-4">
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
                <th className="px-6 py-3 font-medium">Order</th>
                <th className="px-6 py-3 font-medium">Customer</th>
                <th className="px-6 py-3 font-medium">Date</th>
                <th className="px-6 py-3 font-medium">Payment</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    {ordersError ?? 'No orders yet.'}
                  </td>
                </tr>
              )}
              {orders.slice(0, 6).map((o) => (
                <tr key={o.orderNumber} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3">
                    <Link to={`/admin/orders/${o.orderNumber}`} className="font-mono font-semibold text-navy-800 hover:underline">
                      {o.orderNumber}
                    </Link>
                  </td>
                  <td className="px-6 py-3 whitespace-nowrap text-navy-900">{o.buyerName}</td>
                  <td className="px-6 py-3 whitespace-nowrap text-slate-500">{formatDate(o.placedAt)}</td>
                  <td className="px-6 py-3">
                    <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
                  </td>
                  <td className="px-6 py-3">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="px-6 py-3 text-right font-semibold tabular-nums">{formatPrice2(o.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
