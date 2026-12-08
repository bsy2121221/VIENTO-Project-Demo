import { Link, NavLink } from 'react-router-dom'
import { Bell, Boxes, IndianRupee, LayoutDashboard, LifeBuoy, MessageCircleQuestion, Package, ReceiptText, RotateCcw, ShieldAlert, Star, Tag } from 'lucide-react'
import { cn } from '@/lib/format'
import { isApiError } from '@/lib/apiError'
import { PRODUCT_STATUS_LABELS, type ProductStatus } from '@/types/catalog'

/** Tab navigation at the top of every seller panel page. */
export default function SellerNav() {
  const tabs = [
    { to: '/seller/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/seller/products', label: 'Products', icon: Package, end: false },
    { to: '/seller/inventory', label: 'Inventory', icon: Boxes, end: true },
    { to: '/seller/orders', label: 'Orders', icon: ReceiptText, end: false },
    { to: '/seller/returns', label: 'Returns', icon: RotateCcw, end: false },
    { to: '/seller/payments', label: 'Payments', icon: IndianRupee, end: false },
    { to: '/seller/coupons', label: 'Coupons', icon: Tag, end: true },
    { to: '/seller/reviews', label: 'Reviews', icon: Star, end: true },
    { to: '/seller/questions', label: 'Questions', icon: MessageCircleQuestion, end: true },
    { to: '/seller/notifications', label: 'Notifications', icon: Bell, end: true },
    { to: '/seller/tickets', label: 'Support', icon: LifeBuoy, end: false },
  ]
  return (
    <nav aria-label="Seller panel" className="no-scrollbar mb-6 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
      {tabs.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn('inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition', isActive ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900')
          }
        >
          <Icon className="h-4 w-4" aria-hidden /> {label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Message text of any error thrown by a service call. */
export const errorMessage = (e: unknown, fallback: string) => (isApiError(e) || e instanceof Error ? e.message : fallback)

/** True for the 403 the API returns while the seller account is not approved. */
export const isNotApproved = (e: unknown) => isApiError(e) && e.status === 403

/** Shown instead of a seller page while the seller account is not approved yet. */
export function NotApprovedPanel() {
  return (
    <div className="card flex flex-col items-center gap-3 p-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <ShieldAlert className="h-7 w-7" aria-hidden />
      </span>
      <h2 className="text-lg font-bold">Your seller account is not approved yet</h2>
      <p className="max-w-md text-sm text-slate-600">You can add products and manage stock once our team approves your seller application.</p>
      <Link to="/seller/onboarding" className="btn btn-primary mt-2">
        Go to my application
      </Link>
    </div>
  )
}

const STATUS_STYLES: Record<ProductStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 ring-slate-400/30',
  pending: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  rejected: 'bg-red-50 text-red-700 ring-red-600/20',
  disabled: 'bg-red-50 text-red-700 ring-red-600/20',
  paused: 'bg-sky-50 text-sky-700 ring-sky-600/20',
}

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', STATUS_STYLES[status])}>{PRODUCT_STATUS_LABELS[status]}</span>
  )
}
