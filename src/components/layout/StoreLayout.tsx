import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, Heart, LifeBuoy, LogIn, LogOut, Mail, MapPin, Menu, Phone, Receipt, RotateCcw, Search, ShieldCheck, ShoppingBag, Star, Store, Truck, User, UserCog, X } from 'lucide-react'
import NotificationBell from '@/components/notifications/NotificationBell'
import { Logo } from '@/components/ui'
import { useCart } from '@/context/CartContext'
import { useCustomerAuth } from '@/context/CustomerAuthContext'
import { useToast } from '@/context/ToastContext'
import { CategoryIcon, tint } from '@/components/marketplace'
import { useCatalog } from '@/context/StoreContext'
import { cn } from '@/lib/format'
import { homeFor } from '@/lib/sessionHome'
import { useSession } from '@/lib/tokenStore'
import { authService } from '@/services/authService'
import { telHref, useSiteSettings } from '@/lib/siteSettings'

/** Scrolling announcement bar. Messages and the test-environment notice come from the platform settings (admin). */
function AnnouncementBar() {
  const settings = useSiteSettings()
  const announcements = settings.lines('store.announcements')
  const demoNotice = settings.get('store.demoNotice').trim()
  if (announcements.length === 0 && !demoNotice) return null
  return (
    <div className="bg-rainbow flex h-9 items-center overflow-hidden text-[13px] font-medium text-white">
      <p className="sr-only">{[demoNotice, ...announcements].filter(Boolean).join('. ')}.</p>
      <div className="animate-marquee flex w-max shrink-0 hover:[animation-play-state:paused]" aria-hidden>
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {demoNotice && (
              <span className="flex items-center px-6">
                <span className="demo-badge mr-2 border-white/40 bg-white/15 text-white">Client demo</span>
                {demoNotice}
              </span>
            )}
            {announcements.map((a, i) => (
              <span key={`${i}-${a}`} className="flex items-center gap-6 px-6 whitespace-nowrap">
                <span className="text-white/70">✦</span> {a}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

const SOCIAL: Array<{ key: string; label: string }> = [
  { key: 'social.instagram', label: 'Instagram' },
  { key: 'social.facebook', label: 'Facebook' },
  { key: 'social.youtube', label: 'YouTube' },
  { key: 'social.x', label: 'X' },
  { key: 'social.linkedin', label: 'LinkedIn' },
]

const NAV = [
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact Us' },
]

const ACCOUNT_LINKS = [
  { to: '/account/profile', label: 'My Profile', icon: UserCog },
  { to: '/account/addresses', label: 'My Addresses', icon: MapPin },
  { to: '/orders', label: 'My Orders', icon: Receipt },
  { to: '/returns', label: 'My Returns', icon: RotateCcw },
  { to: '/account/wishlist', label: 'My Wishlist', icon: Heart },
  { to: '/account/reviews', label: 'My Reviews', icon: Star },
  { to: '/account/notifications', label: 'Notifications', icon: Bell },
  { to: '/account/tickets', label: 'Help & Tickets', icon: LifeBuoy },
]

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

function AccountMenu() {
  const { user: customer, logout } = useCustomerAuth()
  const session = useSession()
  // Sellers / admins are signed in too, even without the Customer role: show their dashboard link.
  const home = homeFor(session.user)
  const user = customer ?? (home && session.user ? { name: session.user.displayName, email: session.user.email ?? '', phone: session.user.mobile } : null)
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => setOpen(false), [location.pathname])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const signOut = async () => {
    setOpen(false)
    await (customer ? logout() : authService.logout())
    toast.success('Signed out', 'See you again soon.')
    if (location.pathname.startsWith('/orders') || location.pathname.startsWith('/account')) navigate('/')
  }

  const item = 'flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-navy-900 transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('flex items-center gap-2 rounded-full p-1.5 text-navy-900 transition hover:bg-navy-50', !user && 'p-2.5', open && 'bg-navy-50')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={user ? `Account menu for ${user.name}` : 'Account menu'}
      >
        {user ? (
          <>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-gold-300">{initials(user.name)}</span>
            <span className="hidden max-w-[7rem] truncate text-sm font-semibold xl:inline">{user.name.split(' ')[0]}</span>
            <ChevronDown className={cn('hidden h-3.5 w-3.5 transition xl:block', open && 'rotate-180')} aria-hidden />
          </>
        ) : (
          <User className="h-5 w-5" />
        )}
      </button>
      <div
        id="account-menu"
        role="menu"
        className={cn(
          'absolute top-full right-0 z-50 mt-2 w-64 origin-top-right overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-navy-900/10 transition duration-150',
          open ? 'visible scale-100 opacity-100' : 'invisible pointer-events-none scale-95 opacity-0',
        )}
      >
        {user ? (
          <>
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <p className="truncate text-sm font-bold text-navy-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email || `+91 ${user.phone}`}</p>
            </div>
            <div className="py-1">
              {home && (
                <Link to={home} role="menuitem" className={cn(item, 'font-bold text-fuchsia-700')}>
                  <ShieldCheck className="h-4 w-4" aria-hidden /> {home === '/admin' ? 'Admin panel' : home === '/seller/dashboard' ? 'Seller dashboard' : 'My seller application'}
                </Link>
              )}
              {customer && ACCOUNT_LINKS.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} role="menuitem" className={item}>
                  <Icon className="h-4 w-4 text-slate-400" aria-hidden /> {label}
                </Link>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-2 p-4">
            <p className="text-sm font-bold text-navy-900">Welcome to VIENTo</p>
            <p className="text-xs text-slate-500">Sign in with your mobile number to see your orders and saved addresses.</p>
            <div className="flex gap-2 pt-1">
              <Link to="/login" state={{ from: location.pathname + location.search }} role="menuitem" className="btn btn-primary btn-sm flex-1">
                <LogIn className="h-4 w-4" aria-hidden /> Sign in / Join
              </Link>
            </div>
          </div>
        )}
        {user && (
          <div className="border-t border-slate-100 py-1">
            <button type="button" role="menuitem" onClick={() => void signOut()} className={cn(item, 'w-full text-red-600')}>
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])
  return null
}

/** Multicolour strip of every visible category, shown under the main header row. */
function CategoryBar() {
  const { categories } = useCatalog()
  const location = useLocation()
  if (categories.length === 0) return null
  return (
    <nav aria-label="Categories" className="border-t border-slate-100 bg-white">
      <div className="container-page no-scrollbar flex gap-1 overflow-x-auto py-1.5">
        {categories.map((c) => {
          const active = location.pathname === `/collections/${c.id}`
          return (
            <Link
              key={c.id}
              to={`/collections/${c.id}`}
              aria-current={active ? 'page' : undefined}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-slate-700 transition hover:bg-[var(--c-bg)] hover:text-[var(--c)]"
              style={{ ['--c' as string]: c.color, ['--c-bg' as string]: tint(c.color, 0.1), ...(active ? { backgroundColor: tint(c.color, 0.12), color: c.color } : {}) }}
            >
              <CategoryIcon category={c} className="h-4 w-4" />
              {c.name}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

function Header() {
  const { count } = useCart()
  const { categories } = useCatalog()
  const [open, setOpen] = useState(false)
  const [exploreOpen, setExploreOpen] = useState(false)
  const [mobileExploreOpen, setMobileExploreOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const exploreActive = location.pathname.startsWith('/collections')

  useEffect(() => {
    setOpen(false)
    setExploreOpen(false)
    setMobileExploreOpen(false)
  }, [location.pathname, location.search])

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    navigate(query.trim() ? `/products?q=${encodeURIComponent(query.trim())}` : '/products')
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn('relative py-2 text-sm font-medium transition-colors', isActive ? 'text-navy-900 after:absolute after:inset-x-0 after:-bottom-[1px] after:h-0.5 after:rounded after:bg-gold-400' : 'text-slate-600 hover:text-navy-900')

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <AnnouncementBar />
      <div className="container-page flex h-16 items-center gap-6 lg:h-[72px]">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/products" className={linkClass}>
            Shop All
          </NavLink>
          <div
            className="relative"
            onMouseEnter={() => setExploreOpen(true)}
            onMouseLeave={() => setExploreOpen(false)}
            onFocus={() => setExploreOpen(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setExploreOpen(false)
            }}
          >
            <button
              type="button"
              className={cn(
                'relative inline-flex items-center gap-1 py-2 text-sm font-medium transition-colors',
                exploreOpen || exploreActive ? 'text-navy-900' : 'text-slate-600 hover:text-navy-900',
                exploreActive && 'after:absolute after:inset-x-0 after:-bottom-[1px] after:h-0.5 after:rounded after:bg-gold-400',
              )}
              aria-haspopup="menu"
              aria-expanded={exploreOpen}
              aria-controls="nav-explore-menu"
            >
              Explore <ChevronDown className={cn('h-3.5 w-3.5 transition duration-200', exploreOpen && 'rotate-180')} aria-hidden />
            </button>
            <div
              id="nav-explore-menu"
              role="menu"
              aria-label="Explore categories"
              className={cn(
                'absolute top-full left-0 z-40 w-[34rem] origin-top pt-2 transition duration-200',
                exploreOpen ? 'visible scale-100 opacity-100' : 'invisible pointer-events-none scale-95 opacity-0',
              )}
            >
              <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-navy-900/10">
                {categories.map((c) => (
                  <Link
                    key={c.id}
                    to={`/collections/${c.id}`}
                    role="menuitem"
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: tint(c.color, 0.14), color: c.color }}>
                      <CategoryIcon category={c} className="h-4 w-4" />
                    </span>
                    {c.name}
                  </Link>
                ))}
                <Link to="/sell" role="menuitem" className="bg-rainbow col-span-2 mt-1 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-white">
                  <Store className="h-4 w-4" aria-hidden /> Sell your products on VIENTo
                </Link>
              </div>
            </div>
          </div>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={linkClass}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <form onSubmit={submitSearch} role="search" className="ml-auto hidden w-full max-w-xs md:block">
          <label htmlFor="header-search" className="sr-only">
            Search products
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input id="header-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search décor, tools, kitchen…" className="input rounded-full bg-slate-50 py-2 pl-9" />
          </div>
        </form>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link to="/sell" className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-fuchsia-700 transition hover:bg-fuchsia-50 xl:inline-flex">
            <Store className="h-4 w-4" aria-hidden /> Become a Seller
          </Link>
          <NotificationBell />
          <AccountMenu />
          <Link to="/cart" className="relative rounded-full p-2.5 text-navy-900 transition hover:bg-navy-50" aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}>
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span key={count} className="animate-scale-in absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-400 px-1 text-[11px] font-bold text-navy-950">
                {count}
              </span>
            )}
          </Link>
          <button className="rounded-full p-2.5 text-navy-900 hover:bg-navy-50 lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Open menu'}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div id="mobile-nav" className="animate-fade-up border-t border-slate-100 bg-white lg:hidden">
          <div className="container-page space-y-1 py-4">
            <form onSubmit={submitSearch} role="search" className="mb-3 md:hidden">
              <label htmlFor="mobile-search" className="sr-only">
                Search products
              </label>
              <input id="mobile-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products…" className="input" />
            </form>
            <NavLink to="/" end className={({ isActive }) => cn('block rounded-lg px-3 py-2.5 font-medium', isActive ? 'bg-navy-50 text-navy-900' : 'text-slate-700 hover:bg-slate-50')}>
              Home
            </NavLink>
            <NavLink to="/products" className={({ isActive }) => cn('block rounded-lg px-3 py-2.5 font-medium', isActive ? 'bg-navy-50 text-navy-900' : 'text-slate-700 hover:bg-slate-50')}>
              Shop All
            </NavLink>
            <div>
              <button
                type="button"
                className={cn('flex w-full items-center justify-between rounded-lg px-3 py-2.5 font-medium', exploreActive || mobileExploreOpen ? 'bg-navy-50 text-navy-900' : 'text-slate-700 hover:bg-slate-50')}
                aria-expanded={mobileExploreOpen}
                onClick={() => setMobileExploreOpen((v) => !v)}
              >
                Explore <ChevronDown className={cn('h-4 w-4 transition', mobileExploreOpen && 'rotate-180')} aria-hidden />
              </button>
              {mobileExploreOpen && (
                <div className="mt-1 space-y-1 border-l border-slate-200 pl-3 ml-3">
                  {categories.map((c) => (
                    <Link key={c.id} to={`/collections/${c.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      <span style={{ color: c.color }}>
                        <CategoryIcon category={c} className="h-4 w-4" />
                      </span>
                      {c.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('block rounded-lg px-3 py-2.5 font-medium', isActive ? 'bg-navy-50 text-navy-900' : 'text-slate-700 hover:bg-slate-50')}>
                {n.label}
              </NavLink>
            ))}
            <Link to="/sell" className="bg-rainbow mt-2 flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 font-bold text-white">
              <Store className="h-4 w-4" aria-hidden /> Become a Seller
            </Link>
          </div>
        </div>
      )}
      <CategoryBar />
    </header>
  )
}

function Footer() {
  const { categories } = useCatalog()
  const settings = useSiteSettings()
  const phone = settings.get('support.phone')
  const email = settings.get('support.email')
  const address = settings.get('company.address')
  const phoneHref = telHref(phone)
  const social = SOCIAL.map((s) => ({ ...s, url: settings.get(s.key) })).filter((s) => /^https?:\/\//i.test(s.url))
  return (
    <footer className="mt-24 bg-navy-950 text-navy-200">
      <div className="container-page grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Logo light />
          {settings.get('store.footerAbout') && <p className="mt-4 max-w-xs text-sm leading-relaxed text-navy-300">{settings.get('store.footerAbout')}</p>}
          <div className="mt-6 flex flex-wrap gap-4 text-xs text-navy-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-gold-300" aria-hidden /> 1-year guarantee
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-gold-300" aria-hidden /> Pan-India delivery
            </span>
          </div>
        </div>
        <div className="lg:col-span-2">
          <h3 className="text-sm font-semibold text-white">Shop</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {categories.slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link to={`/collections/${c.id}`} className="inline-flex items-center gap-2 hover:text-white">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                  {c.name}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/products" className="font-semibold text-gold-300 hover:text-gold-200">
                All products →
              </Link>
            </li>
          </ul>
          <h3 className="mt-8 text-sm font-semibold text-white">Sell with us</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link to="/sell" className="hover:text-gold-300">
                Become a Seller
              </Link>
            </li>
          </ul>
        </div>
        <div className="lg:col-span-2">
          <h3 className="text-sm font-semibold text-white">Customer care</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/about" className="hover:text-gold-300">About Us</Link></li>
            <li><Link to="/contact" className="hover:text-gold-300">Contact Us</Link></li>
            <li><Link to="/help" className="hover:text-gold-300">Help Centre</Link></li>
            <li><Link to="/orders" className="hover:text-gold-300">My Orders</Link></li>
            <li><Link to="/account/wishlist" className="hover:text-gold-300">My Wishlist</Link></li>
            <li><Link to="/policies/shipping" className="hover:text-gold-300">Shipping Policy</Link></li>
            <li><Link to="/policies/returns" className="hover:text-gold-300">Returns &amp; Warranty</Link></li>
            <li><Link to="/policies/privacy" className="hover:text-gold-300">Privacy Policy</Link></li>
            <li><Link to="/policies/terms" className="hover:text-gold-300">Terms of Use</Link></li>
            <li><Link to="/pages/faq" className="hover:text-gold-300">FAQ</Link></li>
          </ul>
        </div>
        <div className="lg:col-span-4">
          <h3 className="text-sm font-semibold text-white">Contact us</h3>
          {settings.get('support.hours') && <p className="mt-1 text-xs text-navy-400">{settings.get('support.hours')}</p>}
          <ul className="mt-4 space-y-3 text-sm">
            {address && (
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden /> {address}
              </li>
            )}
            {phone && (
              <li className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-gold-300" aria-hidden />
                {phoneHref ? (
                  <a href={phoneHref} className="hover:text-white">
                    {phone}
                  </a>
                ) : (
                  phone
                )}
              </li>
            )}
            {email && (
              <li className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-gold-300" aria-hidden />
                <a href={`mailto:${email}`} className="hover:text-white">
                  {email}
                </a>
              </li>
            )}
          </ul>
          {social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2 text-xs font-semibold" aria-label="VIENTo on social media">
              {social.map((s) => (
                <li key={s.key}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-full border border-white/15 px-3 py-1.5 hover:border-gold-300 hover:text-gold-300">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-3 py-6 text-xs text-navy-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {settings.get('company.legalName') || 'VIENTo'}.{settings.get('store.footerNote') && ` ${settings.get('store.footerNote')}`}
          </p>
          <Link to="/admin" className="hover:text-gold-300">
            Admin demo →
          </Link>
        </div>
      </div>
    </footer>
  )
}

export default function StoreLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-[100] rounded bg-navy-900 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
