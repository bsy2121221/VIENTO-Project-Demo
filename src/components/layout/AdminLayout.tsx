import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BarChart3,
  BellRing,
  History,
  IndianRupee,
  Wallet,
  Boxes,
  ExternalLink,
  FileText,
  Home,
  Image,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Mail,
  Menu,
  MessageCircleQuestion,
  Package,
  RotateCcw,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  Store,
  Tag,
  Undo2,
  X,
} from 'lucide-react'
import NotificationBell from '@/components/notifications/NotificationBell'
import { Logo, PageLoader } from '@/components/ui'
import { useAdminAuth } from '@/context/AdminAuthContext'
import { adminCatalogService } from '@/services/catalogService'
import { adminSellerService } from '@/services/adminSellerService'
import { cn } from '@/lib/format'
import { PageSuspense } from '@/components/layout/PageFallback'

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAdminAuth()
  const location = useLocation()
  if (loading) return <PageLoader label="Checking your session…" />
  if (!session) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

export default function AdminLayout() {
  const { session, logout } = useAdminAuth()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  // Badge counts from the API, refreshed on every page change. Errors (e.g. 403 for a missing permission) just hide the badge.
  const [badges, setBadges] = useState<{ products?: number; sellers?: number; lowStock?: number }>({})
  useEffect(() => {
    let cancelled = false
    const set = (patch: typeof badges) => !cancelled && setBadges((b) => ({ ...b, ...patch }))
    adminCatalogService.productCounts().then((c) => set({ products: c.pending })).catch(() => set({ products: undefined }))
    adminSellerService.counts().then((c) => set({ sellers: c.submitted + c.underReview })).catch(() => set({ sellers: undefined }))
    adminCatalogService.inventorySummary().then((s) => set({ lowStock: s.lowStockCount + s.outOfStockCount })).catch(() => set({ lowStock: undefined }))
    return () => {
      cancelled = true
    }
  }, [location.pathname])

  const perms = session?.permissions ?? []
  const ALL_NAV: Array<{ to: string; label: string; icon: typeof Tag; end?: boolean; badge?: number; perm?: string; role?: string }> = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/products', label: 'Products', icon: Package, badge: badges.products || undefined },
    { to: '/admin/categories', label: 'Categories', icon: LayoutGrid },
    { to: '/admin/attributes', label: 'Attributes & Brands', icon: SlidersHorizontal },
    { to: '/admin/sellers', label: 'Sellers', icon: Store, badge: badges.sellers || undefined },
    { to: '/admin/inventory', label: 'Inventory', icon: Boxes, badge: badges.lowStock || undefined },
    { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
    { to: '/admin/returns', label: 'Returns', icon: RotateCcw },
    { to: '/admin/refunds', label: 'Refunds', icon: Undo2 },
    { to: '/admin/coupons', label: 'Coupons', icon: Tag },
    { to: '/admin/finance', label: 'Finance', icon: IndianRupee, perm: 'finance.view' },
    { to: '/admin/settlements', label: 'Settlements', icon: Wallet, perm: 'finance.view' },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3, perm: 'reports.view' },
    { to: '/admin/reviews', label: 'Reviews', icon: Star, perm: 'reviews.manage' },
    { to: '/admin/questions', label: 'Questions', icon: MessageCircleQuestion, perm: 'reviews.manage' },
    { to: '/admin/tickets', label: 'Support tickets', icon: LifeBuoy, perm: 'support.manage' },
    { to: '/admin/contact-messages', label: 'Contact messages', icon: Mail, perm: 'support.manage' },
    { to: '/admin/home', label: 'Home page', icon: Home, perm: 'content.manage' },
    { to: '/admin/banners', label: 'Banners', icon: Image, perm: 'content.manage' },
    { to: '/admin/pages', label: 'Pages', icon: FileText, perm: 'content.manage' },
    { to: '/admin/notifications', label: 'Notifications', icon: BellRing, perm: 'content.manage' },
    { to: '/admin/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
    { to: '/admin/audit', label: 'Audit log', icon: History, role: 'SuperAdmin' },
  ]
  // Phase 6/7 screens are shown only with their permission (sign in again after each deploy to get new permissions).
  const NAV = ALL_NAV.filter((n) => (!n.perm || perms.includes(n.perm)) && (!n.role || !!session?.roles.includes(n.role)))

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo light />
        <span className="demo-badge border-gold-400/40 bg-gold-400/10 text-gold-300">Admin</span>
      </div>
      <nav aria-label="Admin" className="mt-4 flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition', isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white')}
          >
            <n.icon className="h-[18px] w-[18px]" aria-hidden />
            <span className="flex-1">{n.label}</span>
            {n.badge && <span className="rounded-full bg-gold-400 px-2 py-0.5 text-[11px] font-bold text-navy-950">{n.badge}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-2 border-t border-white/10 p-4">
        <Link to="/" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-navy-200 hover:bg-white/5 hover:text-white">
          <ExternalLink className="h-4 w-4" aria-hidden /> View storefront
        </Link>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-950 lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="animate-fade-up absolute inset-y-0 left-0 w-72 bg-navy-950">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-3 rounded p-1 text-navy-200 hover:text-white" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-lg p-2 text-navy-900 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open admin menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell allLink="/admin/inbox" />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-navy-900">{session?.name}</p>
              <p className="text-xs text-slate-500">{session?.email}</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-gold-300" aria-hidden>
              {(session?.name ?? 'A')
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]!.toUpperCase())
                .join('')}
            </span>
            <button onClick={() => void logout()} className="btn btn-ghost btn-sm" aria-label="Sign out">
              <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>
        <main id="main" className="p-4 sm:p-6 lg:p-8">
          <PageSuspense>
            <Outlet />
          </PageSuspense>
        </main>
      </div>

    </div>
  )
}

export function AdminPageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
