import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertTriangle, BadgeCheck, Boxes, ClipboardList, LogOut, Package, PackagePlus, PackageX, Plus, Receipt, RotateCcw, Store, Wallet } from 'lucide-react'
import SellerNav, { ProductStatusBadge } from '@/components/seller/SellerNav'
import { sellerCatalogService } from '@/services/catalogService'
import { PRODUCT_STATUSES, type ProductStatus, type StockSummary } from '@/types/catalog'
import { ErrorState, PageLoader } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { apiClient } from '@/lib/apiClient'
import { isApiError } from '@/lib/apiError'
import { formatDate } from '@/lib/format'
import { authService } from '@/services/authService'
import type { SellerStatus } from '@/services/sellerOnboardingService'
import SalesOverview from './SellerSalesOverview'

interface SellerDashboard {
  sellerCode: string
  storeName?: string
  slug?: string
  logoUrl?: string
  status: SellerStatus
  approvedAt?: string
}

/* ======================================================================
   /seller/dashboard: home of an approved seller. The API lets only approved
   sellers in (checked in the database), so anyone else goes to onboarding.
   ====================================================================== */

const SECTIONS: { icon: typeof Receipt; title: string; text: string; to?: string; cta?: string; phase?: string }[] = [
  { icon: Receipt, title: 'Orders', text: 'Accept, pack and ship your orders.', to: '/seller/orders', cta: 'View orders' },
  { icon: RotateCcw, title: 'Returns', text: 'Approve, receive and close return requests.', to: '/seller/returns', cta: 'View returns' },
  { icon: Wallet, title: 'Payments', text: 'Payouts, your ledger and statements.', to: '/seller/payments', cta: 'View payments' },
]

export default function SellerDashboardPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<SellerDashboard | null>(null)
  const [notApproved, setNotApproved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [counts, setCounts] = useState<Partial<Record<ProductStatus, number>> | null>(null)
  const [stock, setStock] = useState<StockSummary | null>(null)

  const load = async () => {
    setError(null)
    try {
      setData(await apiClient.get<SellerDashboard>('/seller/dashboard'))
      // Catalogue numbers are a bonus: the dashboard still shows if they fail.
      const [c, st] = await Promise.allSettled([sellerCatalogService.counts(), sellerCatalogService.inventorySummary()])
      if (c.status === 'fulfilled') setCounts(c.value)
      if (st.status === 'fulfilled') setStock(st.value)
    } catch (e) {
      if (isApiError(e) && e.status === 403) setNotApproved(true)
      else setError(isApiError(e) ? e.message : 'Could not load your dashboard.')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  if (notApproved) return <Navigate to="/seller/onboarding" replace />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <PageLoader label="Loading your dashboard…" />

  const signOut = async () => {
    await authService.logout()
    toast.success('Signed out', 'See you again soon.')
    navigate('/')
  }

  return (
    <div className="container-page py-8 lg:py-10">
      <SellerNav />
      <div className="card flex flex-wrap items-center gap-5 p-6">
        <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
          {data.logoUrl ? <img src={data.logoUrl} alt="" className="h-full w-full object-cover" /> : <Store className="h-8 w-8 text-slate-400" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wider text-fuchsia-700 uppercase">Seller dashboard</p>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{data.storeName ?? 'Your store'}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <BadgeCheck className="h-4 w-4" aria-hidden /> Approved{data.approvedAt ? ` on ${formatDate(data.approvedAt)}` : ''}
            </span>
            · Seller ID <span className="font-mono font-semibold text-navy-900">{data.sellerCode}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/seller/onboarding" className="btn btn-outline">
            <ClipboardList className="h-4 w-4" aria-hidden /> My application
          </Link>
          <button type="button" className="btn btn-outline text-red-600" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </button>
        </div>
      </div>

      <SalesOverview />

      <CatalogueOverview counts={counts} stock={stock} />

      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map(({ icon: Icon, title, text, to, cta, phase }) => (
          <div key={title} className="card p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-900">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-bold">{title}</h2>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
            {to ? (
              <Link to={to} className="btn btn-outline mt-4 px-3 py-2 text-sm">
                {cta}
              </Link>
            ) : (
              <p className="mt-3 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Coming in {phase}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function CatalogueOverview({ counts, stock }: { counts: Partial<Record<ProductStatus, number>> | null; stock: StockSummary | null }) {
  const total = counts ? Object.values(counts).reduce((a, b) => a + (b ?? 0), 0) : 0
  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-2">
      <div className="card p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Package className="h-5 w-5 text-navy-700" aria-hidden /> Products
          </h2>
          <div className="flex gap-2">
            <Link to="/seller/products" className="btn btn-outline px-3 py-2 text-sm">
              View all
            </Link>
            <Link to="/seller/products/new" className="btn btn-primary px-3 py-2 text-sm">
              <Plus className="h-4 w-4" aria-hidden /> Add
            </Link>
          </div>
        </div>
        {!counts ? (
          <p className="mt-4 text-sm text-slate-500">Product numbers are not available right now.</p>
        ) : total === 0 ? (
          <div className="mt-4 flex items-start gap-3 rounded-xl bg-navy-50 p-4 text-sm text-navy-900">
            <PackagePlus className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <p>You have no products yet. Add your first product with its variants, prices, stock and photos, then send it for approval.</p>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {PRODUCT_STATUSES.map((s) => (
              <li key={s} className="rounded-xl border border-slate-200 p-3">
                <p className="text-2xl font-extrabold text-navy-900">{counts[s] ?? 0}</p>
                <ProductStatusBadge status={s} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Boxes className="h-5 w-5 text-navy-700" aria-hidden /> Stock
          </h2>
          <Link to="/seller/inventory" className="btn btn-outline px-3 py-2 text-sm">
            Manage stock
          </Link>
        </div>
        {!stock ? (
          <p className="mt-4 text-sm text-slate-500">Stock numbers are not available right now.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3">
            <li className="rounded-xl border border-slate-200 p-3">
              <p className="text-2xl font-extrabold text-navy-900">{stock.variantCount}</p>
              <p className="text-xs text-slate-500">Variants tracked</p>
            </li>
            <li className="rounded-xl border border-slate-200 p-3">
              <p className="text-2xl font-extrabold text-navy-900">{stock.unitsAvailable.toLocaleString('en-IN')}</p>
              <p className="text-xs text-slate-500">Units available</p>
            </li>
            <li className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <Link to="/seller/inventory" className="block">
                <p className="flex items-center gap-1.5 text-2xl font-extrabold text-amber-700">
                  <AlertTriangle className="h-5 w-5" aria-hidden /> {stock.lowStockCount}
                </p>
                <p className="text-xs text-amber-800">Low stock</p>
              </Link>
            </li>
            <li className="rounded-xl border border-red-200 bg-red-50 p-3">
              <Link to="/seller/inventory" className="block">
                <p className="flex items-center gap-1.5 text-2xl font-extrabold text-red-600">
                  <PackageX className="h-5 w-5" aria-hidden /> {stock.outOfStockCount}
                </p>
                <p className="text-xs text-red-700">Out of stock</p>
              </Link>
            </li>
          </ul>
        )}
      </div>
    </div>
  )
}
